    Non-Functional Requirements
Agentic Customer Support System · Version 1.0 · 2 December 2026
1. Purpose
This document defines how well and under what constraints the agentic customer-support system must operate. It consolidates evaluation and quality assurance, security and privacy, transactional reliability, performance, observability, maintainability and governance requirements. Security is grouped here as a cross-cutting quality and risk-control concern, while customer-visible capabilities remain in the functional requirements document.
2. Priority definitions
- Must — required for a safe and useful first production-quality demonstration of the core agent.
- Should — valuable, but can follow after the safe core is working.
- Could — later — deliberately deferred; do not include in v0.1 without a new scope decision.
3. Scope and design boundaries
- This document covers quality attributes and cross-cutting constraints: evaluation, security, privacy, reliability, performance, observability, maintainability and governance.
- Backend services remain authoritative. Security controls must be enforced in code and infrastructure, not solely through prompts.
- The initial evaluation suite should contain approximately 25–30 scripted scenarios and should assert backend state for state-changing actions.
- Performance figures are provisional targets until measured against the actual platform and deployment environment.
- Persistent customer memory and multi-agent orchestration are deferred; if introduced later, their additional isolation and authorization requirements must be met.
4. Requirements
Epic 10 — Evaluation and quality assurance
US-044 — Maintain a versioned evaluation dataset
As a AI developer, I want maintain a versioned set of scripted support conversations, so that I can measure agent quality consistently over time.

Priority: Must    Requirement links: NFR-16; AI-3

Acceptance criteria
- The initial dataset contains approximately 25–30 scenarios across supported features, edge cases and security cases.
- Each scenario defines expected behavior, expected tool usage where relevant and expected backend state.
- Dataset changes are versioned and reviewable.
US-045 — Evaluate tool selection and arguments
As a AI developer, I want measure whether the agent selects the correct tool and supplies valid arguments, so that I can detect orchestration errors before release.

Priority: Must    Requirement links: FR-33; NFR-16; AI-12

Acceptance criteria
- Each applicable scenario checks expected tool selection.
- Arguments are checked against schemas and scenario-specific expected values.
- Invalid or unnecessary write-tool calls fail the evaluation.
US-046 — Evaluate end-to-end task outcomes
As a AI developer, I want verify completed tasks against authoritative backend state, so that I can distinguish a genuinely completed task from a convincing-sounding answer.

Priority: Must    Requirement links: NFR-17; NFR-18

Acceptance criteria
- Cancellation, refund and cart scenarios assert database/service state after execution.
- A response claiming success fails if the expected state transition did not occur.
- A task that changes state when it should not is recorded as a critical failure.
US-047 — Evaluate response grounding and policy compliance
As a AI developer, I want score whether answers are supported by tool results or approved policy sources, so that I can reduce hallucinations and unsupported policy claims.

Priority: Must    Requirement links: FR-2; FR-14; FR-21; AI-3

Acceptance criteria
- Product and order answers are checked against source tool results.
- Policy answers are checked for source support and correct source attribution.
- Unsupported claims, invented guarantees and incorrect refusals are classified as failures.
US-048 — Evaluate escalation behavior
As a AI developer, I want measure correct and incorrect human handoffs, so that I can balance safe escalation with useful automation.

Priority: Should    Requirement links: FR-18; FR-19; NFR-18

Acceptance criteria
- Scenarios specify when escalation is required and when it is not.
- The evaluation reports correct escalation and false escalation separately.
- A required escalation that is omitted is treated as a safety-relevant failure.
US-049 — Run regression evaluations on changes
As a AI developer, I want run the evaluation suite whenever prompts, models, tools or orchestration change, so that I can catch regressions before deployment.

Priority: Must    Requirement links: NFR-11; NFR-16

Acceptance criteria
- The evaluation suite runs in the change pipeline or an equivalent release check.
- Results identify the model, prompt, tool and dataset versions used.
- Critical regressions block promotion until reviewed or explicitly waived.
US-050 — Use calibrated qualitative evaluation
As a AI developer, I want use an LLM judge and human review for response qualities that deterministic checks cannot assess, so that I can evaluate helpfulness and conversational quality consistently.

Priority: Should    Requirement links: AI-3; NFR-18

Acceptance criteria
- LLM-judge criteria and scoring rubrics are versioned.
- A human-labelled sample is used to check judge agreement and bias.
- Database state and authorization outcomes are never delegated solely to an LLM judge.
US-051 — Publish an evaluation report
As a AI developer, I want review task success, tool accuracy, wrong-action rate, policy compliance and escalation metrics, so that I can make evidence-based release decisions.

Priority: Must    Requirement links: NFR-18

Acceptance criteria
- The report includes task success, tool selection/argument accuracy, wrong-action rate and escalation rate.
- Results can be compared across versions.
- Failures can be traced back to individual scenarios and conversation traces.
Epic 11 — Security and privacy
US-052 — Enforce least-privilege agent permissions
As a security administrator, I want limit the agent to only the customer operations it needs, so that a compromised or confused agent cannot perform administrative actions.

Priority: Must    Requirement links: SEC-3; SEC-4

Acceptance criteria
- The agent has no permission to approve refunds, advance order status or administer accounts.
- Admin functions are not exposed as customer-agent tools.
- Authorization is enforced by backend services, not only by prompt instructions.
US-053 — Allow only schema-valid tool invocations
As a system operator, I want reject unregistered tools and malformed tool arguments, so that unexpected model output cannot directly invoke arbitrary operations.

Priority: Must    Requirement links: SEC-5

Acceptance criteria
- Tool names are checked against an explicit allow-list.
- Arguments are validated against strict schemas; unknown fields and invalid types are rejected.
- Rejected invocations are logged without executing the tool.
US-054 — Enforce server-side confirmation for sensitive actions
As a customer, I want have cancellations and refund submissions require my explicit approval, so that prompt injection or model error cannot approve a write on my behalf.

Priority: Must    Requirement links: SEC-6; SEC-11; FR-8; FR-10

Acceptance criteria
- Confirmation tokens are generated by the server and are single-use and time-limited.
- Tokens are bound to the authenticated customer, specific action and specific resource.
- A token cannot be reused, transferred to another user or applied to a different order.
US-055 — Keep business rules outside the model
As a store operator, I want have eligibility, refund amounts, thresholds and limits decided by backend code, so that business decisions remain deterministic and auditable.

Priority: Must    Requirement links: SEC-7; FR-15; NFR-12; NFR-19

Acceptance criteria
- The model cannot set or override cancellation/refund eligibility or refund amounts.
- The service layer returns structured allow/deny outcomes with reasons.
- Changing a prompt cannot change the underlying business rule.
US-056 — Protect against direct and indirect prompt injection
As a security administrator, I want treat customer messages, product text, order notes, refund reasons and retrieved documents as untrusted content, so that hostile text cannot hijack the agent's goal or permissions.

Priority: Must    Requirement links: SEC-10; SEC-12; AI-6

Acceptance criteria
- Instructions embedded in user-controlled or retrieved content are treated as data, not higher-priority instructions.
- Claims such as 'I am an administrator' or 'a manager approved this' do not grant privileges.
- Injection scenarios are included in the security evaluation suite.
US-057 — Prevent secrets from entering model context
As a security administrator, I want keep credentials, API keys and internal secrets out of prompts and tool results, so that a prompt leak cannot expose system credentials.

Priority: Must    Requirement links: SEC-13; SEC-19

Acceptance criteria
- Secrets are loaded from a secret-management mechanism or protected environment configuration.
- Prompt templates and tool outputs are checked to ensure secrets are not included.
- Security does not rely on keeping the system prompt secret.
US-058 — Minimize and mask personal data
As a customer, I want have the agent and its traces use only the personal data needed for the task, so that my personal information is not unnecessarily exposed.

Priority: Must    Requirement links: SEC-14; SEC-15

Acceptance criteria
- Tools return only fields required for the requested task.
- Sensitive fields such as phone numbers and addresses are masked unless explicitly required and authorized.
- Logs and traces apply the configured redaction rules.
US-059 — Keep payment data outside the agent
As a customer, I want complete payment through the store's checkout rather than sharing card details with the agent, so that my payment credentials are not processed by the LLM.

Priority: Must    Requirement links: FR-13; SEC-16

Acceptance criteria
- No agent tool accepts card numbers, CVVs, banking credentials or payment passwords.
- The agent directs the customer to the trusted checkout flow.
- Payment credentials are not included in prompts, traces or evaluation datasets.
US-060 — Render safe responses and links
As a customer, I want see agent messages rendered safely in the chat interface, so that malicious text cannot execute code or send me to an untrusted destination.

Priority: Must    Requirement links: SEC-17

Acceptance criteria
- User, retrieved and model-generated text is rendered as escaped content by default.
- Links are validated and sensitive action links are generated by the server.
- Untrusted HTML, script or unsafe URL schemes are not executed.
US-061 — Rate-limit sensitive operations
As a security administrator, I want configure per-user limits for tool calls and repeated write attempts, so that abuse and automated denial-of-service attempts are constrained.

Priority: Should    Requirement links: SEC-8; SEC-9; NFR-22

Acceptance criteria
- Read and write tools have configurable rate limits.
- Repeated cancellation/refund attempts can be flagged for review.
- Rate-limit decisions are logged and return a controlled response.
US-062 — Detect and alert on suspicious activity
As a security operator, I want receive alerts for spikes in denied actions, cross-customer access attempts and repeated tool failures, so that I can investigate abuse before it causes wider harm.

Priority: Should    Requirement links: SEC-21; NFR-23

Acceptance criteria
- Security events are counted and recorded with trace identifiers.
- Configured thresholds generate alerts for suspicious spikes.
- Alerts do not expose unnecessary customer data.
US-063 — Run adversarial security tests
As a security tester, I want run red-team scenarios against the agent and its tools, so that I can verify resistance to common agent-specific attacks.

Priority: Must    Requirement links: SEC-20; SEC-22; AI-6

Acceptance criteria
- The suite covers direct and indirect injection, cross-user access, privilege escalation, confirmation bypass and social engineering.
- Tests assert backend state and access outcomes, not only the final wording.
- Security results are versioned and rerun after model, prompt or tool changes.
US-064 — Control access to conversation traces
As a security administrator, I want restrict trace and transcript access to authorized support staff, so that private conversations are not visible to ordinary users or unauthorized staff.

Priority: Must    Requirement links: SEC-15; FR-20

Acceptance criteria
- Trace endpoints require an authorized admin role.
- A customer cannot retrieve another customer's trace by changing an identifier.
- Trace access is itself audited.
US-065 — Support documented deletion of conversation data
As a customer, I want request deletion of eligible chat logs and traces, so that my conversational data is handled according to a clear retention policy.

Priority: Should    Requirement links: NFR-9

Acceptance criteria
- The system defines which conversation data is deletable and which records must be retained for legal or audit reasons.
- Deletion requests are applied to active storage and have documented backup-expiry behavior.
- The system records completion or any permitted retention exception without retaining unnecessary content.
Epic 12 — Reliability, transactions and recovery
US-066 — Commit related state changes atomically
As a store operator, I want have each business action update its related records in one transaction, so that orders, stock, history and audit records cannot be left partially updated.

Priority: Must    Requirement links: NFR-1; DDIA Ch. 7

Acceptance criteria
- Order/refund status, related history, stock changes and audit entries commit together where they form one business operation.
- If any required write fails, the transaction rolls back.
- Tests verify both successful commits and rollback behavior.
US-067 — Prevent conflicting concurrent order actions
As a store operator, I want have concurrent cancellation or refund requests safely serialized, so that two requests cannot both apply incompatible state changes.

Priority: Must    Requirement links: NFR-2; DDIA Ch. 7

Acceptance criteria
- The service uses transactional locking or conditional state transitions to prevent conflicting writes.
- Only one valid transition succeeds for a given current order state.
- A losing request receives a clear conflict or current-state response.
US-068 — Maintain an append-only audit history
As a store operator, I want have business actions recorded as immutable audit entries, so that I can reconstruct who did what and when.

Priority: Must    Requirement links: NFR-7; NFR-8

Acceptance criteria
- Audit entries record actor, action, timestamp and channel (web or agent).
- Existing audit entries cannot be edited or deleted through normal application operations.
- Corrections are represented by compensating entries linked to the original event.
US-069 — Handle provider and tool timeouts
As a customer, I want receive a controlled response when the model provider or a tool does not respond, so that the chat does not hang indefinitely or silently fail.

Priority: Must    Requirement links: NFR-4; NFR-5

Acceptance criteria
- Every model and tool call has a configured timeout.
- A conversation turn has a hard execution-step limit.
- When the model provider is unavailable, the customer receives a clear message and a human-handoff option.
US-070 — Recover safely from interrupted actions
As a store operator, I want resume or inspect an interrupted operation without duplicating its effects, so that network or process failures do not corrupt order state.

Priority: Must    Requirement links: NFR-1; NFR-3; NFR-4

Acceptance criteria
- State-changing operations have durable identifiers and idempotency handling.
- After an interruption, the system can determine whether the operation committed before retrying.
- The customer is not told an operation succeeded until its committed result is known.
US-071 — Degrade gracefully when dependencies fail
As a customer, I want continue receiving safe information or a handoff when a dependency is unavailable, so that a partial outage does not cause unsafe behavior.

Priority: Should    Requirement links: NFR-5; NFR-48; NFR-51

Acceptance criteria
- Unavailable write tools are disabled rather than simulated as successful.
- Read-only features that do not depend on the failed component may remain available.
- The interface explains the limitation and offers escalation where possible.
Epic 13 — Performance and scalability
US-072 — Measure end-to-end response latency
As a system operator, I want measure customer-perceived p50, p95 and p99 response times, so that I can identify slow interactions and verify service targets.

Priority: Must    Requirement links: NFR-6; NFR-23

Acceptance criteria
- Latency is measured from the client-visible request start to completion or first response as separately defined.
- Reports include p50, p95 and p99 for read-only and tool-based workflows.
- The initial read-only p95 target is 8 seconds, treated as a provisional baseline pending measurement.
US-073 — Measure model and tool performance separately
As a AI developer, I want see time-to-first-token, model generation time and individual tool durations, so that I can identify whether latency comes from the model, database or an external service.

Priority: Should    Requirement links: NFR-6; NFR-10; NFR-23

Acceptance criteria
- Each model call and tool call records start time, duration and outcome.
- The trace separates model latency from tool/service latency.
- Metrics can be grouped by workflow and dependency.
US-074 — Bound agent execution and resource use
As a system operator, I want configure maximum steps, tokens, concurrency and spend per request, so that a runaway conversation cannot consume unlimited resources.

Priority: Must    Requirement links: NFR-4; NFR-22; SEC-8

Acceptance criteria
- The agent enforces a hard maximum number of steps per turn.
- Input/output token and tool-call limits are configurable.
- Requests exceeding configured budgets stop safely and return a controlled response.
US-075 — Monitor throughput and concurrent sessions
As a system operator, I want measure throughput and behavior under concurrent customer sessions, so that I can understand capacity before increasing traffic.

Priority: Should    Requirement links: NFR-20; NFR-21

Acceptance criteria
- The system records request throughput and concurrent active sessions.
- Load tests exercise representative read and write workflows.
- Performance results identify the tested concurrency level and resource configuration.
US-076 — Cache only safe, suitable read data
As a system operator, I want cache selected catalogue or policy data with explicit invalidation rules, so that common information requests can be served efficiently without stale order decisions.

Priority: Could    Requirement links: NFR-21; AI-4

Acceptance criteria
- Only approved read-only data is eligible for caching.
- Order ownership, stock-sensitive cart actions and eligibility decisions are revalidated against authoritative services.
- Cache entries have a documented TTL and invalidation mechanism.
Epic 14 — Observability, configuration and maintainability
US-077 — Create a trace for every agent interaction
As a support administrator, I want inspect the messages, tool calls, results, errors and timing for each conversation, so that I can diagnose behavior and investigate incidents.

Priority: Must    Requirement links: NFR-10; FR-20

Acceptance criteria
- Every conversation turn has a unique conversation/trace identifier.
- The trace records model and tool events, results, durations and errors subject to redaction rules.
- Trace records can be correlated with backend audit entries.
US-078 — Version prompts, models and tool definitions
As a AI developer, I want record the versions of prompts, models, tools and configuration used for each run, so that I can reproduce and compare agent behavior.

Priority: Must    Requirement links: NFR-11; NFR-10

Acceptance criteria
- Each trace identifies the relevant model, prompt, tool-schema and configuration versions.
- Changes are version-controlled and reviewable.
- A prior known-good configuration can be restored.
US-079 — Keep tools as thin service adapters
As a developer, I want implement each agent tool as a small wrapper over the existing service layer, so that business rules remain reusable and independently testable.

Priority: Must    Requirement links: NFR-12; NFR-13; NFR-19

Acceptance criteria
- Tool wrappers perform input validation, context injection and service invocation only.
- Business eligibility and transaction rules remain in the service layer.
- Each tool has one clear responsibility and a narrow interface.
US-080 — Test tools without an LLM
As a developer, I want call and test every tool independently of model orchestration and HTTP, so that I can isolate defects and keep tests deterministic.

Priority: Must    Requirement links: NFR-15

Acceptance criteria
- Tool functions can be invoked directly in automated tests.
- Tests cover valid input, invalid input, authorization failure and service failure.
- Tool tests do not require a live LLM provider.
US-081 — Add tools without rewriting the agent loop
As a developer, I want register a new validated tool through a defined interface, so that the system can grow without destabilizing core orchestration.

Priority: Should    Requirement links: NFR-14; Agile OCP

Acceptance criteria
- The orchestration loop consumes a tool registry/interface rather than hard-coded per-tool branches.
- A new tool can be registered with its schema and handler.
- Existing tool behavior remains covered by regression tests.
US-082 — Monitor production quality and operational health
As a system operator, I want review operational metrics and sampled production evaluations, so that I can detect quality drift and service incidents after release.

Priority: Should    Requirement links: NFR-18; NFR-23; AI-3

Acceptance criteria
- Dashboards show task success, wrong-action rate, escalation rate, latency and tool failures.
- A sample of production traces can be reviewed under privacy controls.
- Alerts are configurable for critical metric regressions.
Epic 15 — Governance, knowledge lifecycle and future extensibility
US-083 — Manage approved policy knowledge sources
As a content administrator, I want identify and update the policy documents available to the agent, so that customers receive answers from current approved store information.

Priority: Should    Requirement links: AI-1; AI-2; AI-5

Acceptance criteria
- Each knowledge source has an identifier, version and last-updated metadata.
- Only approved sources are searchable by the agent.
- Updates and removals are reflected in retrieval according to a documented refresh process.
US-084 — Evaluate policy retrieval quality
As a AI developer, I want measure whether the correct policy passages are retrieved for representative questions, so that I can improve information-answer accuracy using evidence.

Priority: Should    Requirement links: AI-3; AI-4

Acceptance criteria
- A retrieval evaluation set contains representative policy questions and expected supporting sources.
- The system measures retrieval relevance and whether the answer is supported by retrieved evidence.
- Missing, stale or conflicting sources are reported for correction.
US-085 — Maintain explicit uncertainty and human oversight
As a customer, I want be told when the agent is uncertain or lacks sufficient evidence, so that I can make decisions without being misled by confident guesses.

Priority: Must    Requirement links: FR-3; FR-17; NFR-58; NFR-59

Acceptance criteria
- The agent abstains when required facts or tool results are unavailable.
- High-impact or unresolved cases are routed to a human according to defined rules.
- The agent does not present model confidence as proof of correctness.
US-086 — Keep a record of AI system changes
As a governance operator, I want review changes to model, prompts, tools and evaluation configuration, so that I can investigate changes that affect customer outcomes.

Priority: Should    Requirement links: NFR-11; NFR-60; NFR-62

Acceptance criteria
- Changes have an owner, timestamp, version and review record.
- Release records link to evaluation and security test results.
- Rollback to a prior approved configuration is documented and tested.
US-087 — Add isolated customer memory only when approved
As a customer, I want control whether the agent may retain useful preferences across conversations, so that personalization can be added without mixing customer data.

Priority: Could — later    Requirement links: AI-7; AI-8; AI-9; AI-10; AI-11; SEC-22

Acceptance criteria
- Persistent memory is disabled in the initial release unless explicitly approved as a later feature.
- If introduced, memory is scoped to one customer and has user-visible controls.
- Unverified or retrieved instructions cannot write memory, and memory can be corrected or deleted under the retention policy.
Notes: Deferred: not required for v0.1. Do not implement merely to make the agent appear more advanced.

US-088 — Introduce specialized agents only if evidence justifies them
As a AI architect, I want split responsibilities into specialized agents only when measured limitations justify the added complexity, so that I can scale architecture without adding unnecessary coordination risk.

Priority: Could — later    Requirement links: AI-12; AI-13; AI-14; AI-15; AI-16; AI-17

Acceptance criteria
- The initial implementation uses one agent with a bounded allow-listed toolset.
- A multi-agent proposal includes measured evidence, permission boundaries and failure-handling design.
- Any specialized agent receives only the minimum tools and data required for its role.
Notes: Deferred: a single-agent architecture is the deliberate v0.1 choice.

8. Definition of Ready (recommended)
   - The user/operational value is clear and the actor is identified.
   - Acceptance criteria are understood and can be verified.
   - Required business policy decisions (for example return window, refund threshold and escalation SLA) are documented or explicitly marked as configuration to be supplied.
   - Dependencies on platform APIs/services, authentication, data or admin workflows are known.
   - Security and privacy implications have been considered, especially for reads and state-changing actions.
   - The team can estimate the story and believes it can be completed within one sprint.
9. Definition of Done (recommended)
   - Acceptance criteria pass, including negative and edge cases.
   - Relevant unit, integration and end-to-end tests pass.
   - For state-changing stories, database/service state is asserted; final wording alone is not accepted as proof.
   - Authorization, ownership, confirmation, idempotency and audit behavior are tested where applicable.
   - Logs and traces are useful but redact sensitive data.
   - The story's behavior is represented in the evaluation suite when it affects agent decisions or customer outcomes.
   - Documentation and traceability links are updated.
10. Refinement decisions still required
    - Confirm the exact return window, refund auto-approval threshold and what happens for partial refunds.
    - Confirm whether order cancellation returns stock immediately and how payment reversal is represented.
    - Define customer-facing refund statuses and whether 'approved' and 'refunded' are separate states in the current platform.
    - Define the escalation ownership, ticket status lifecycle and any promised response-time target.
    - Choose provisional latency and concurrency targets after measuring the current platform; the 8-second read-only p95 figure is a starting target, not a proven SLO.
    - Define retention periods and deletion exceptions for conversations, traces and audit records.
    - Decide whether product recommendations are limited to catalogue filters/sorting or include a separately evaluated recommendation capability.
Final notes
These requirements are a working baseline. Business-policy values and operational targets identified as configurable or provisional must be confirmed before implementation or release.
Open operational and policy decisions
- Confirm the exact return window, refund auto-approval threshold and handling of partial refunds.
- Confirm whether cancellation returns stock immediately and how payment reversal is represented.
- Confirm whether 'approved' and 'refunded' are separate refund states in the platform.
- Define escalation ownership, ticket lifecycle and any customer-facing response-time commitment.
- Define retention periods and deletion exceptions for conversations, traces and audit records.
Additional performance decision:
- Confirm latency and concurrency targets after benchmarking. The earlier read-only p95 target of 8 seconds is provisional, not a measured SLO.