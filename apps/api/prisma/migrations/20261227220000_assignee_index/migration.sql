-- Everybody who is not an admin sees the requests with a step in their name, so each list looks
-- them up. With 100,000 requests it goes from 400 to 50 ms. See docs/ARCHITECTURE.md.
CREATE INDEX "approval_steps_assignee_idx" ON "approval_steps"("tenant_id", "assignee_id", "request_id")
    WHERE "assignee_id" IS NOT NULL;
