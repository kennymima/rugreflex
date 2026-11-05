CREATE TABLE IF NOT EXISTS public.mining_daily_login_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  streak_count integer NOT NULL CHECK (streak_count > 0),
  base_points integer NOT NULL CHECK (base_points > 0),
  bonus_points integer NOT NULL DEFAULT 0 CHECK (bonus_points >= 0),
  total_points integer NOT NULL CHECK (total_points > 0)
);

CREATE INDEX IF NOT EXISTS mining_daily_login_user_claimed_idx
  ON public.mining_daily_login_claims (user_id, claimed_at DESC);

ALTER TABLE public.mining_daily_login_claims ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_mining_daily_login(p_user_id uuid)
RETURNS TABLE (
  claimed boolean,
  message text,
  claimed_at timestamptz,
  next_claim_at timestamptz,
  streak_count integer,
  base_points integer,
  bonus_points integer,
  total_points integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_now timestamptz := now();
  v_campaign_active boolean := false;
  v_last_claim timestamptz;
  v_streak integer := 1;
  v_base integer := 10;
  v_bonus integer := 0;
  v_total integer;
  v_claim_id uuid;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_user_id::text, 0)
  );

  SELECT
    COALESCE(
      enabled
      AND (starts_at IS NULL OR starts_at <= v_now)
      AND (ends_at IS NULL OR ends_at >= v_now),
      false
    )
  INTO v_campaign_active
  FROM public.mining_campaign_settings
  WHERE id = true;

  IF NOT COALESCE(v_campaign_active, false) THEN
    RETURN QUERY SELECT
      false, 'Mining campaign is not active'::text,
      NULL::timestamptz, NULL::timestamptz,
      0, 0, 0, 0;
    RETURN;
  END IF;

  SELECT c.claimed_at, c.streak_count
  INTO v_last_claim, v_streak
  FROM public.mining_daily_login_claims c
  WHERE c.user_id = p_user_id
  ORDER BY c.claimed_at DESC
  LIMIT 1;

  IF v_last_claim IS NOT NULL
     AND v_now < v_last_claim + interval '24 hours' THEN
    RETURN QUERY SELECT
      false, 'Daily reward is still on cooldown'::text,
      v_last_claim, v_last_claim + interval '24 hours',
      v_streak, 0, 0, 0;
    RETURN;
  END IF;

  IF v_last_claim IS NULL
     OR v_now > v_last_claim + interval '48 hours' THEN
    v_streak := 1;
  ELSE
    v_streak := v_streak + 1;
  END IF;

  v_bonus := CASE v_streak
    WHEN 7 THEN 25
    WHEN 14 THEN 50
    WHEN 30 THEN 100
    ELSE 0
  END;

  v_total := v_base + v_bonus;

  INSERT INTO public.mining_daily_login_claims (
    user_id, claimed_at, streak_count,
    base_points, bonus_points, total_points
  )
  VALUES (
    p_user_id, v_now, v_streak,
    v_base, v_bonus, v_total
  )
  RETURNING id INTO v_claim_id;

  INSERT INTO public.mining_points_ledger (
    user_id, source_type, source_id,
    points_awarded, reward_snapshot, idempotency_key
  )
  VALUES (
    p_user_id, 'daily_login', v_claim_id,
    v_total, v_total, 'daily-login:' || v_claim_id::text
  );

  RETURN QUERY SELECT
    true, 'Daily reward claimed successfully'::text,
    v_now, v_now + interval '24 hours',
    v_streak, v_base, v_bonus, v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_mining_daily_login(uuid)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.claim_mining_daily_login(uuid)
  TO authenticated;
