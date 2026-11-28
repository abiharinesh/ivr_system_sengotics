-- Allow tenant-wide role assignments (org_unit_id IS NULL with access_scope = 'all_org_units').
ALTER TABLE "user_roles"
  ALTER COLUMN "org_unit_id" DROP NOT NULL;

-- Prevent duplicate tenant-wide assignments where org_unit_id is NULL.
CREATE UNIQUE INDEX IF NOT EXISTS "user_roles_tenant_wide_unique_idx"
  ON "user_roles" ("user_id", "role_id", "tenant_id")
  WHERE "org_unit_id" IS NULL AND "department_id" IS NULL;

-- Update the tenant isolation trigger to handle NULL org_unit_id (tenant-wide roles).
CREATE OR REPLACE FUNCTION "user_roles_tenant_guard"() RETURNS TRIGGER AS $$
DECLARE
  branch_tenant TEXT;
  user_tenant   TEXT;
BEGIN
  SELECT "tenant_id" INTO user_tenant FROM "users" WHERE "id" = NEW."user_id";

  IF NEW."org_unit_id" IS NULL THEN
    IF NEW."access_scope" IS DISTINCT FROM 'all_org_units' THEN
      RAISE EXCEPTION
        'user_roles with NULL org_unit_id must have access_scope = all_org_units (got %)',
        NEW."access_scope";
    END IF;

    IF user_tenant IS NOT NULL AND NEW."tenant_id" IS DISTINCT FROM user_tenant THEN
      RAISE EXCEPTION
        'user_roles.tenant_id (%) does not match user % tenant (%)',
        NEW."tenant_id", NEW."user_id", user_tenant;
    END IF;

    RETURN NEW;
  END IF;

  SELECT "tenant_id" INTO branch_tenant FROM "org_units" WHERE "id" = NEW."org_unit_id";

  IF branch_tenant IS NOT NULL AND NEW."tenant_id" IS DISTINCT FROM branch_tenant THEN
    RAISE EXCEPTION
      'user_roles.tenant_id (%) does not match the branch tenant (%) for org_unit_id %',
      NEW."tenant_id", branch_tenant, NEW."org_unit_id";
  END IF;

  IF user_tenant IS NOT NULL AND user_tenant IS DISTINCT FROM branch_tenant THEN
    RAISE EXCEPTION
      'user % belongs to tenant % but org_unit % belongs to tenant %',
      NEW."user_id", user_tenant, NEW."org_unit_id", branch_tenant;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
