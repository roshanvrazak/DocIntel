import os
import re
import json
import logging
import asyncio
import time
import uuid
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, field_validator
from typing import List, Optional
from backend.app.agents.graph import graph
from backend.app.api.dependencies.auth import verify_api_key
from backend.app.api.dependencies.limiter import limiter
from backend.app.services.metrics import observe_query_duration

router = APIRouter()
logger = logging.getLogger(__name__)

MAX_QUERY_LENGTH = int(os.getenv("MAX_QUERY_LENGTH", "2000"))

_INJECTION_PATTERNS = re.compile(
    r"(ignore\s+(previous|all|above|prior)\s+(instructions?|prompts?|context)|"
    r"disregard\s+(previous|all|above|prior)\s+(instructions?|prompts?|context)|"
    r"you\s+are\s+now\s+|new\s+persona|act\s+as\s+(?!an?\s+expert)|"
    r"system\s*:\s*you|<\s*system\s*>)",
    re.IGNORECASE,
)

CITATION_SENTINEL = "\n\n__CITATIONS_JSON__\n"
# Emitted instead of an answer when the pipeline raises, so the UI can render a
# real error state rather than presenting the failure text as a normal answer.
ERROR_SENTINEL = "\n__DOCINTEL_ERROR__\n"


class ChatRequest(BaseModel):
    query: str
    action: Optional[str] = "qa"
    doc_ids: Optional[List[str]] = []

    @field_validator("query")
    @classmethod
    def query_must_be_valid(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Query cannot be empty.")
        if len(v) > MAX_QUERY_LENGTH:
            raise ValueError(f"Query exceeds the maximum length of {MAX_QUERY_LENGTH} characters.")
        if _INJECTION_PATTERNS.search(v):
            raise ValueError("Query contains disallowed content.")
        return v


@router.post("/api/chat", dependencies=[Depends(verify_api_key)])
@limiter.limit("30/minute")
async def chat_endpoint(request: Request, body: ChatRequest):
    """Streams a text response followed by a citation JSON block."""
    doc_uuids = []
    for d_id in (body.doc_ids or []):
        try:
            doc_uuids.append(uuid.UUID(d_id))
        except ValueError:
            logger.warning("Invalid UUID provided: %s", d_id)

    # Normalise frontend action names to backend intent tokens.
    # The UI uses American spellings / shorthand; the graph uses the canonical set.
    _ACTION_MAP = {
        "summarize": "summarise",
        "summarize_each": "summarise_each",
        "search": "qa",           # semantic search falls through to RAG
        "contradictions": "contradict",
    }
    action = _ACTION_MAP.get(body.action or "qa", body.action or "qa")

    initial_state = {
        "query": body.query,
        "documents": doc_uuids,
        "intent": action if action != "qa" else None,
        "retry_count": 0,
    }

    async def generate_response():
        try:
            _t0 = time.monotonic()
            result = await graph.ainvoke(initial_state)
            observe_query_duration(time.monotonic() - _t0)
            final_response = result.get("final_response") or result.get("draft_response")

            if not final_response:
                yield "I'm sorry, I couldn't generate a response for that query."
                return

            # Stream text word by word
            words = final_response.split(" ")
            for i, word in enumerate(words):
                yield word + (" " if i < len(words) - 1 else "")
                await asyncio.sleep(0.02)

            # Append real citations from retrieved_chunks
            raw_chunks = result.get("retrieved_chunks", [])
            if raw_chunks:
                citations = [
                    {
                        "id": c.get("chunk_id", str(i)),
                        "chunk_id": c.get("chunk_id"),
                        "doc_id": c.get("document_id"),
                        "filename": c.get("filename", "Unknown"),
                        "text": c.get("content", "")[:400],
                        "page_number": c.get("page_number"),
                        "relevance_score": round(float(c.get("score", 0)), 3),
                    }
                    for i, c in enumerate(raw_chunks[:5])
                ]
                yield CITATION_SENTINEL + json.dumps(citations)

        except Exception:
            logger.error("Unhandled error in chat_endpoint", exc_info=True)
            yield ERROR_SENTINEL + json.dumps(
                {"message": "The agent failed while processing this request."}
            )

    return StreamingResponse(generate_response(), media_type="text/plain")
