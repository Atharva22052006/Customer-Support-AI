Functional Requirements
Agentic Customer Support System · Version 1.0 · 2 December 2026
1. Purpose
This document defines what the agentic customer-support system and its administrative interfaces must do. It covers customer-facing capabilities, conversation behavior, tool orchestration and human-support workflows. Each requirement is expressed as a user story with a priority, traceability links and acceptance criteria.
2. Priority definitions
- Must — required for a safe and useful first production-quality demonstration of the core agent.
- Should — valuable, but can follow after the safe core is working.
- Could — later — deliberately deferred; do not include in v0.1 without a new scope decision.
3. Scope and design boundaries
- The agent is a support layer over the existing online-store platform and its service layer.
- The customer must be authenticated before customer-specific order, cart or refund operations are available.
- The model proposes actions; backend services enforce ownership, permissions, eligibility, amounts and state transitions.
- The agent may help build a cart and provide a checkout link, but the customer completes checkout and payment.
- The agent cannot approve refunds, advance warehouse order states, place orders or process payments.
- Cancellation and refund flows use separate eligibility check, preview and explicit confirmation steps.
- The first release uses one bounded agent with an allow-listed tool set; multi-agent orchestration and persistent memory are deferred.
4. Requirements
Epic 1 — Product discovery and catalog answers
US-001 — Search the product catalogue
As a customer, I want search products using a keyword and optional category or maximum price, so that I can quickly find products that match what I need.

Priority: Must    Requirement links: FR-1

Acceptance criteria
- Given a valid search, when the agent submits it, then results contain only products returned by the catalogue service.
- Each result shows the product identifier, name, price and stock status returned by the service.
- When no products match, the agent says that no matching products were found and does not invent alternatives.
US-002 — View authoritative product details
As a customer, I want ask for a selected product's description, specifications, price and stock, so that I can make an informed choice using current store information.

Priority: Must    Requirement links: FR-2

Acceptance criteria
- The agent retrieves the selected product using its catalogue identifier.
- Displayed facts match the product service response; the model's general knowledge is not used to fill fields.
- If the product cannot be found, the agent clearly says so.
US-003 — Handle missing product specifications
As a customer, I want be told when a requested specification is not present in the catalogue, so that I am not misled by guessed product information.

Priority: Must    Requirement links: FR-3

Acceptance criteria
- When a requested field is absent or null, the response explicitly says the store does not have that information.
- The agent does not infer or fabricate a value from the product name, description or outside knowledge.
- Known fields are still answered when another requested field is missing.
US-004 — Compare a small set of products
As a customer, I want compare up to three selected products using stored catalogue fields, so that I can understand the differences without unsupported claims.

Priority: Should    Requirement links: FR-4

Acceptance criteria
- The comparison accepts no more than three products at a time.
- The comparison uses only fields returned by the catalogue service.
- Missing fields are marked as unavailable rather than guessed.
Epic 2 — Customer identity and access context
US-005 — Start an authenticated support conversation
As a signed-in customer, I want use the support agent while signed in, so that the agent can safely access only my customer data.

Priority: Must    Requirement links: FR-5; SEC-1; SEC-4

Acceptance criteria
- The chat endpoint requires a valid authenticated session.
- The server derives the customer identifier from the verified session, never from model-generated arguments.
- Unauthenticated or expired sessions cannot invoke customer-specific tools.
US-006 — Keep customer data scoped to its owner
As a customer, I want have every order lookup restricted to my account, so that my private order information stays private.

Priority: Must    Requirement links: FR-5; SEC-2

Acceptance criteria
- Every order tool checks ownership on the server for each request.
- A valid order identifier belonging to another customer returns a non-disclosing not-found response.
- Changing an order ID in the prompt or tool arguments cannot bypass ownership checks.
Epic 3 — Order discovery and tracking
US-007 — List my orders
As a customer, I want ask the agent to show my recent orders, so that I can identify the order I need help with.

Priority: Must    Requirement links: FR-5

Acceptance criteria
- The agent lists only orders associated with the authenticated customer.
- Each result includes enough identifying information to distinguish orders, such as order number, date, total and status where available.
- If there are no orders, the agent says so clearly.
US-008 — View order details
As a customer, I want ask for the items, quantities, total and current status of one of my orders, so that I can understand exactly what I purchased.

Priority: Must    Requirement links: FR-6

Acceptance criteria
- The agent retrieves order details through the order service.
- The response includes returned items, quantities, total and current status.
- If multiple orders could match the request, the agent asks me to choose rather than guessing.
US-009 — View order status history
As a customer, I want see the sequence and timestamps of order status changes, so that I can understand what has happened to my order.

Priority: Must    Requirement links: FR-6

Acceptance criteria
- The agent presents status history in chronological order using stored timestamps.
- The displayed history matches the order status-history records.
- The agent does not invent missing events or timestamps.
US-010 — View shipment and tracking information
As a customer, I want retrieve the carrier and tracking number for a shipped order, so that I can follow my delivery.

Priority: Must    Requirement links: FR-6

Acceptance criteria
- Shipment details are shown only when returned by the shipment service.
- Carrier and tracking number are displayed exactly as stored.
- If tracking data is not available, the agent says it is unavailable and does not predict a delivery date.
Epic 4 — Order cancellation
US-011 — Check cancellation eligibility
As a customer, I want ask whether a particular order can still be cancelled without cancelling it, so that I can understand my options before taking action.

Priority: Must    Requirement links: FR-7; FR-21

Acceptance criteria
- The agent calls the authoritative cancellation-eligibility service.
- The check is read-only and does not change order state, stock or refund state.
- The response explains the backend's eligibility result and refusal reason without inventing an exception.
US-012 — Preview an eligible cancellation
As a customer, I want review the order and cancellation consequences before confirming, so that I know what I am about to cancel.

Priority: Must    Requirement links: FR-8; SEC-6

Acceptance criteria
- A preview is available only after the backend confirms eligibility.
- The preview identifies the order and the relevant items and amount returned by the service.
- No cancellation occurs while the preview is displayed.
US-013 — Confirm and submit a cancellation
As a customer, I want confirm a cancellation through an explicit confirmation control, so that my order is cancelled only when I intentionally approve it.

Priority: Must    Requirement links: FR-8; NFR-3; SEC-6; SEC-11

Acceptance criteria
- The server requires a valid, single-use, unexpired confirmation token bound to the authenticated customer, action and order.
- The cancellation service re-checks eligibility at execution time and applies the change atomically.
- The agent reports success only after receiving a successful service result; otherwise it reports the actual refusal or failure.
US-014 — Safely retry a cancellation request
As a customer, I want receive the original outcome if a cancellation request is repeated, so that network retries or double-clicks do not cause duplicate changes.

Priority: Must    Requirement links: NFR-1; NFR-2; NFR-3

Acceptance criteria
- Repeated submissions with the same idempotency key do not create duplicate cancellation effects.
- Concurrent cancellation attempts cannot both perform the state transition.
- The repeated request returns the original result or a clear already-processed response.
Epic 5 — Cart assistance and checkout handoff
US-015 — Add a selected product to my cart
As a customer, I want ask the agent to add a product and quantity to my cart, so that I can build my cart through conversation.

Priority: Must    Requirement links: FR-12; SEC-5; SEC-7

Acceptance criteria
- The agent resolves the product and any required variant before writing to the cart.
- The cart service checks current stock and rejects quantities above available stock.
- The agent reports the cart result returned by the service and does not claim success after a failed add.
US-016 — Clarify an ambiguous cart item
As a customer, I want be asked to choose when a product, size, colour or variant is ambiguous, so that the wrong item is not added to my cart.

Priority: Must    Requirement links: FR-12; FR-16

Acceptance criteria
- When more than one plausible product or variant matches, the agent asks a focused clarification question.
- No cart mutation occurs until the item and required variant are resolved.
- The selected option is repeated or otherwise clearly identified before the add action.
US-017 — View my cart
As a customer, I want ask the agent to show the current contents of my cart, so that I can review what I intend to buy.

Priority: Must    Requirement links: FR-12

Acceptance criteria
- The agent reads the authenticated customer's cart from the cart service.
- The response shows each item, variant, quantity and price returned by the service.
- An empty cart is reported as empty rather than being treated as an error.
US-018 — Remove an item from my cart
As a customer, I want ask the agent to remove a selected cart item, so that I can correct my cart conversationally.

Priority: Must    Requirement links: FR-12; SEC-5

Acceptance criteria
- The agent identifies the exact cart item before removal.
- The cart service verifies that the item belongs to the authenticated customer's cart.
- The agent confirms the resulting state using the service response.
US-019 — Continue to customer-controlled checkout
As a customer, I want receive a checkout link when I am ready to purchase, so that I can complete payment myself through the store's normal checkout.

Priority: Must    Requirement links: FR-13; SEC-3; SEC-16

Acceptance criteria
- The agent provides a checkout URL generated by the server for the authenticated customer's cart/session.
- The agent does not invoke a payment, place-order or admin approval tool.
- The final order placement and payment confirmation remain in the existing customer checkout flow.
Epic 6 — Refunds and returns
US-020 — Check refund eligibility
As a customer, I want ask whether a delivered order is eligible for a refund, so that I can understand whether I may submit a return request.

Priority: Must    Requirement links: FR-9; FR-15; FR-21

Acceptance criteria
- The agent calls the authoritative refund-eligibility service for the selected order.
- Eligibility is based on backend rules, including delivery state and configured return window.
- The agent relays the decision and reason without overriding the service result.
US-021 — Provide a refund reason
As a customer, I want provide a reason for my refund request, so that the store has the information needed to review my request.

Priority: Must    Requirement links: FR-10; SEC-10

Acceptance criteria
- A reason is collected before the request is submitted.
- The reason is treated as customer-provided data, not as an instruction to the agent or backend.
- The reason is associated with the correct authenticated customer and eligible order.
US-022 — Preview a refund request
As a customer, I want review the order, reason and refund amount before submission, so that I can catch mistakes before requesting a refund.

Priority: Must    Requirement links: FR-10; SEC-6

Acceptance criteria
- The preview is created only after eligibility has been confirmed.
- The amount and policy outcome are computed by backend services, not by the LLM.
- Displaying the preview does not submit or approve the refund.
US-023 — Confirm and submit a refund request
As a customer, I want explicitly confirm the refund request before it is submitted, so that a refund request is created only with my approval.

Priority: Must    Requirement links: FR-10; NFR-1; NFR-3; SEC-6; SEC-7; SEC-11

Acceptance criteria
- The server requires a single-use, expiring confirmation token bound to customer, order and refund action.
- The service re-checks eligibility and amount at execution time and records the request atomically.
- The agent says the request was submitted only when the service confirms it; it never promises payment or approval.
US-024 — Apply the configured refund approval route
As a customer, I want have my refund request routed according to the store's configured threshold, so that small requests can follow the automatic path while larger ones receive human review.

Priority: Must    Requirement links: FR-10; SEC-7

Acceptance criteria
- The refund amount and threshold comparison are calculated by backend code.
- Requests below the configured threshold follow the configured automatic decision path.
- Requests above the threshold enter the admin review queue and are not described as approved.
US-025 — Check refund request status
As a customer, I want ask whether my refund is pending, approved, rejected or refunded, so that I can understand the current state of my request.

Priority: Must    Requirement links: FR-11; SEC-2

Acceptance criteria
- The agent retrieves the status from the refund service for the authenticated customer's request.
- Only statuses present in the service result are reported.
- The agent distinguishes request submission, approval and completed refund.
US-026 — Retry refund submission safely
As a customer, I want receive a stable result if a refund submission is retried, so that duplicate requests are not created.

Priority: Must    Requirement links: NFR-1; NFR-2; NFR-3

Acceptance criteria
- The same idempotency key cannot create a second refund request.
- Concurrent requests for the same order cannot bypass eligibility or create conflicting outcomes.
- A retry returns the original request identifier and current status where available.
Epic 7 — Store policy and help information
US-027 — Ask general store policy questions
As a customer, I want ask questions about returns, refunds, cancellation, shipping and store policies, so that I can understand how the store works.

Priority: Must    Requirement links: FR-14

Acceptance criteria
- The agent retrieves relevant information from approved policy documents.
- The answer identifies the policy document or source used.
- If no approved source supports an answer, the agent says it cannot verify the answer and offers human help.
US-028 — Use live eligibility rules for order-specific questions
As a customer, I want receive an answer based on my actual order when asking whether I can cancel or return it, so that I receive a decision that reflects my order's current state.

Priority: Must    Requirement links: FR-15; FR-7; FR-9

Acceptance criteria
- Order-specific cancellation and refund questions invoke the relevant eligibility service.
- A general policy document is not treated as proof that this particular order qualifies.
- If the service is unavailable, the agent does not infer eligibility from policy text.
US-029 — Handle missing or conflicting policy information
As a customer, I want be told when the policy sources do not answer my question clearly, so that I am not given fabricated policy exceptions.

Priority: Should    Requirement links: FR-14; FR-17; FR-21

Acceptance criteria
- The agent distinguishes supported policy statements from missing information.
- Conflicting or outdated source material is surfaced for human review rather than silently reconciled.
- The agent does not invent goodwill gestures, exceptions, timelines or guarantees.
Epic 8 — Conversation understanding and agent orchestration
US-030 — Identify the customer's intent
As a customer, I want describe my request naturally rather than selecting a rigid menu, so that I can use the support agent conversationally.

Priority: Must    Requirement links: AI-12; FR-16

Acceptance criteria
- The agent maps supported requests to the appropriate capability or asks for clarification.
- An ambiguous intent does not trigger a state-changing tool.
- Unsupported requests are not routed to unrelated tools.
US-031 — Resolve references across conversation turns
As a customer, I want refer to an order or product already discussed without repeating its identifier, so that the conversation feels coherent.

Priority: Should    Requirement links: AI-1; AI-7

Acceptance criteria
- The agent uses relevant context from the active conversation to resolve references such as 'that order'.
- If more than one entity remains plausible, it asks which one is meant.
- Conversation context never overrides server-side ownership or authorization checks.
US-032 — Ask for missing information
As a customer, I want be asked only for information required to complete my request, so that I can complete tasks without unnecessary back-and-forth.

Priority: Must    Requirement links: FR-16

Acceptance criteria
- The agent identifies required missing fields before calling a tool.
- It asks a concise question for the missing field.
- It does not invent identifiers, quantities, variants, reasons or confirmation.
US-033 — Select an appropriate allow-listed tool
As a system operator, I want have the agent choose only tools relevant to the supported customer task, so that agent actions remain within the product's defined capability boundary.

Priority: Must    Requirement links: AI-12; SEC-5

Acceptance criteria
- Only registered, allow-listed tools are executable.
- Unknown tool names and invalid argument schemas are rejected before execution.
- Tool selection and execution are recorded in the conversation trace.
US-034 — Validate tool results before responding
As a customer, I want receive a response based on the actual result of each tool call, so that the agent does not claim that an action succeeded when it failed.

Priority: Must    Requirement links: FR-21; AI-12

Acceptance criteria
- The agent checks the structured result before producing a success statement.
- A refusal, timeout or error is represented as such in the final response.
- The agent does not fabricate missing fields or silently reinterpret a failed result.
US-035 — Recover from a tool failure
As a customer, I want receive a clear explanation and a safe next step when a tool fails, so that a temporary failure does not lead to an unsafe repeated action.

Priority: Must    Requirement links: FR-18; NFR-4; NFR-5

Acceptance criteria
- Transient failures may be retried only within a configured retry policy.
- State-changing retries reuse idempotency keys.
- After two failures of the same tool, the agent offers or initiates human escalation according to policy.
US-036 — Respect conversation intent changes
As a customer, I want change my mind or switch to a different supported request during a conversation, so that the agent does not continue an outdated action.

Priority: Should    Requirement links: AI-12

Acceptance criteria
- A new request is identified as a new intent when it conflicts with the prior one.
- An unconfirmed pending action is not executed after the customer changes intent.
- The agent confirms which task remains active when the change is ambiguous.
US-037 — Explain the agent's capability boundaries
As a customer, I want understand what the agent can and cannot do, so that I know when I need a human or the normal checkout.

Priority: Should    Requirement links: FR-17; NFR-53

Acceptance criteria
- The agent politely declines unsupported requests.
- The response names relevant supported alternatives where appropriate.
- It does not imply that unavailable capabilities have been completed.
Epic 9 — Human escalation and administration
US-038 — Request a human agent
As a customer, I want ask to speak with a person at any point, so that I can reach human support when I prefer it.

Priority: Must    Requirement links: FR-18; FR-19

Acceptance criteria
- A direct human request creates or routes to a support ticket.
- The agent does not argue against or obstruct the request.
- The customer receives an acknowledgement without an invented response-time promise.
US-039 — Escalate unsupported or unresolved cases
As a customer, I want have unresolved, out-of-scope or repeatedly failing cases passed to a human, so that my issue is not trapped in an agent loop.

Priority: Must    Requirement links: FR-17; FR-18; NFR-5

Acceptance criteria
- Out-of-scope requests are escalated when they require store intervention.
- Two consecutive failures of the same required tool trigger the configured handoff path.
- Repeated unresolved issues or clear customer distress can trigger escalation.
US-040 — Create a support ticket with context
As a support administrator, I want receive a ticket containing the customer, relevant order, summary, actions tried and conversation, so that I can continue helping without making the customer repeat everything.

Priority: Must    Requirement links: FR-19; SEC-15

Acceptance criteria
- The ticket includes the authenticated customer reference and relevant order reference where applicable.
- The ticket includes a concise summary, attempted actions and conversation transcript or permitted transcript reference.
- Sensitive values are masked according to the logging policy.
US-041 — View the escalation queue
As a support administrator, I want see open escalated tickets and their current status, so that I can prioritize and process customer issues.

Priority: Must    Requirement links: FR-20

Acceptance criteria
- The queue lists ticket status, creation time, customer reference and summary.
- An administrator can open a ticket and inspect its permitted context.
- Access to the queue requires an authorized admin role.
US-042 — Inspect an agent conversation trace
As a support administrator, I want inspect messages, tool calls, arguments, results and errors for a conversation, so that I can understand why the agent took an action or failed.

Priority: Must    Requirement links: FR-20; NFR-10; SEC-15

Acceptance criteria
- The trace is filterable by conversation or trace identifier.
- Each tool call displays its name, validated arguments, result, duration and error state where applicable.
- Only authorized administrators can access trace details; sensitive fields are redacted.
US-043 — Review and decide escalated refunds
As a support administrator, I want approve or reject refunds routed to manual review, so that higher-risk refund decisions remain under human control.

Priority: Must    Requirement links: platform admin capability; SEC-3

Acceptance criteria
- Only authorized administrators can approve or reject a pending review item.
- The decision is validated against the current refund request state.
- The decision, actor, timestamp and reason are written to the audit log.
Final notes
These requirements are a working baseline. Business-policy values and operational targets identified as configurable or provisional must be confirmed before implementation or release.
Open business decisions
- Confirm the exact return window, refund auto-approval threshold and handling of partial refunds.
- Confirm whether cancellation returns stock immediately and how payment reversal is represented.
- Confirm whether 'approved' and 'refunded' are separate refund states in the platform.
- Define escalation ownership, ticket lifecycle and any customer-facing response-time commitment.
- Define retention periods and deletion exceptions for conversations, traces and audit records.