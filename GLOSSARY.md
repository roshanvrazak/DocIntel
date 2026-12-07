# DocIntel

DocIntel is a workspace for asking questions across a set of PDF documents and getting answers with traceable evidence. This glossary fixes the vocabulary used in the interface, tests, and documentation.

## Language

**Workspace**:
The single screen that holds the **Library** and the conversation.
_Avoid_: dashboard, home, research analysis

**Document**:
A PDF the user has added to DocIntel and that can undergo **Ingestion**.
_Avoid_: file, paper, upload

**Library**:
The complete set of **Documents** available in the **Workspace**.
_Avoid_: document scope, processing queue, document library

**Selection**:
The ready **Documents** the user has chosen for an **Answer**.
_Avoid_: document scope, sources active, active documents

**Ingestion**:
The process that turns a newly added **Document** into searchable content.
_Avoid_: processing, parsing, job

**Mode**:
The task the agent performs: Ask, Summarize, Compare, Extract, Action items, or Timeline.
_Avoid_: action, agent action, intent

**Query**:
The user's text for an Ask **Mode**; optional guidance for the other **Modes**.
_Avoid_: prompt, request

**Answer**:
The streamed response produced for a **Query** in a **Mode**, grounded in the **Selection**.
_Avoid_: response, chat response, draft

**Source**:
A passage of evidence behind an **Answer**, identified by **Document** and page.
_Avoid_: citation, chunk, reference
