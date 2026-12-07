import os

import litellm

# The agents call the SDK with provider-prefixed model names (e.g.
# "gemini/gemini-1.5-pro"). Left alone, the SDK would call Google Gemini
# directly instead of the configured LiteLLM proxy. Alias those names through
# the `litellm_proxy` provider so every LLM call goes to LITELLM_PROXY_URL.
litellm.model_alias_map = {
    f"gemini/gemini-1.5-{tier}": f"litellm_proxy/gemini/gemini-1.5-{tier}"
    for tier in ("pro", "flash")
}

# --- Ingestion ---
CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "1000"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "200"))

# --- Retrieval ---
RETRIEVER_TOP_K = int(os.getenv("RETRIEVER_TOP_K", "5"))
RETRIEVAL_CACHE_TTL = int(os.getenv("RETRIEVAL_CACHE_TTL", "300"))  # seconds

# --- Validation ---
FAITHFULNESS_THRESHOLD = float(os.getenv("FAITHFULNESS_THRESHOLD", "0.8"))
VALIDATOR_MAX_RETRIES = int(os.getenv("VALIDATOR_MAX_RETRIES", "3"))

# --- LLM ---
LITELLM_PROXY_URL = os.getenv("LITELLM_PROXY_URL", "http://litellm:4000")
# API key forwarded to LiteLLM proxy. The proxy validates this against its own
# configured keys. Set to a non-empty value matching the proxy's master_key.
LITELLM_API_KEY = os.getenv("LITELLM_API_KEY", "sk-dummy")
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")

# Maximum characters sent as context to any LLM call.
# ~4 chars/token → 200_000 chars ≈ 50k tokens, safely within Gemini 1.5 Pro's 1M window
# while avoiding slow/expensive calls on huge documents.
MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "200000"))
