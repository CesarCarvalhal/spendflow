-- The API role cannot delete companies nor see beyond its own. These functions run as the owner
-- to do only what the demo needs. See docs/ARCHITECTURE.md.

-- Whether the database holds any company that is not a demo.
CREATE FUNCTION has_real_companies() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
    AS $$ SELECT EXISTS (SELECT FROM tenants WHERE NOT is_demo) $$;

-- Deletes a demo with everything in it. Nothing happens if it no longer exists.
CREATE FUNCTION delete_demo(target uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
    AS $$
DECLARE
    target_is_demo boolean;
    people uuid[];
BEGIN
    SELECT is_demo INTO target_is_demo FROM tenants WHERE id = target FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    IF NOT target_is_demo THEN
        RAISE EXCEPTION 'Only demo companies can be deleted';
    END IF;

    SELECT array_agg(user_id) INTO people FROM memberships WHERE tenant_id = target;
    DELETE FROM sessions WHERE tenant_id = target;
    DELETE FROM credential_tokens WHERE tenant_id = target;
    DELETE FROM notifications WHERE tenant_id = target;
    DELETE FROM audit_events WHERE tenant_id = target;
    DELETE FROM budget_entries WHERE tenant_id = target;
    DELETE FROM budgets WHERE tenant_id = target;
    DELETE FROM attachments WHERE tenant_id = target;
    DELETE FROM request_comments WHERE tenant_id = target;
    DELETE FROM approval_steps WHERE tenant_id = target;
    -- Expenses first: they point to their purchase.
    DELETE FROM requests WHERE tenant_id = target AND purchase_id IS NOT NULL;
    DELETE FROM requests WHERE tenant_id = target;
    DELETE FROM approval_rule_steps WHERE tenant_id = target;
    DELETE FROM approval_rules WHERE tenant_id = target;
    DELETE FROM form_categories WHERE tenant_id = target;
    DELETE FROM form_versions WHERE tenant_id = target;
    DELETE FROM forms WHERE tenant_id = target;
    DELETE FROM categories WHERE tenant_id = target;
    DELETE FROM team_members WHERE tenant_id = target;
    DELETE FROM teams WHERE tenant_id = target;
    DELETE FROM user_permissions WHERE tenant_id = target;
    DELETE FROM memberships WHERE tenant_id = target;
    DELETE FROM tenants WHERE id = target;
    -- Someone invited by two visitors stays until the last demo goes.
    DELETE FROM users u
        WHERE u.id = ANY (people)
          AND NOT EXISTS (SELECT FROM memberships m WHERE m.user_id = u.id);
END $$;

-- Returns the deleted ids, so the API can remove their files.
CREATE FUNCTION delete_expired_demos(max_count integer) RETURNS SETOF uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
    AS $$
DECLARE
    expired uuid;
BEGIN
    FOR expired IN
        SELECT id FROM tenants
        WHERE is_demo AND demo_expires_at < now()
        ORDER BY demo_expires_at
        LIMIT max_count
        FOR UPDATE SKIP LOCKED
    LOOP
        PERFORM delete_demo(expired);
        RETURN NEXT expired;
    END LOOP;
END $$;

REVOKE ALL ON FUNCTION has_real_companies(), delete_demo(uuid), delete_expired_demos(integer)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION has_real_companies(), delete_demo(uuid), delete_expired_demos(integer)
    TO spendflow_app;
