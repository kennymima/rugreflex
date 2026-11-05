-- REFLEX MINING: secure Creator Challenge submission and review functions.

CREATE OR REPLACE FUNCTION public.submit_mining_creator_submission(
  p_challenge_id uuid,
  p_platform text,
  p_content_url text,
  p_content_title text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_campaign public.mining_campaign_settings%ROWTYPE;
  v_challenge public.mining_creator_challenges%ROWTYPE;
  v_submission_id uuid;
  v_submission_count integer;
  v_url text := trim(p_content_url);
  v_platform text := lower(trim(p_platform));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_url IS NULL OR length(v_url) > 2048
     OR v_url !~* '^https://' THEN
    RAISE EXCEPTION 'A valid HTTPS video URL is required.';
  END IF;

  IF v_platform IS NULL OR length(v_platform) NOT BETWEEN 2 AND 30 THEN
    RAISE EXCEPTION 'A valid social platform is required.';
  END IF;

  IF p_content_title IS NOT NULL AND length(p_content_title) > 200 THEN
    RAISE EXCEPTION 'Video title is too long.';
  END IF;

  IF p_notes IS NOT NULL AND length(p_notes) > 2000 THEN
    RAISE EXCEPTION 'Submission notes are too long.';
  END IF;

  SELECT * INTO v_campaign
  FROM public.mining_campaign_settings
  WHERE id = true;

  IF NOT FOUND OR NOT v_campaign.enabled
     OR (v_campaign.starts_at IS NOT NULL AND now() < v_campaign.starts_at)
     OR (v_campaign.ends_at IS NOT NULL AND now() >= v_campaign.ends_at) THEN
    RAISE EXCEPTION 'REFLEX Mining campaign is not active.';
  END IF;

  SELECT * INTO v_challenge
  FROM public.mining_creator_challenges
  WHERE id = p_challenge_id
  FOR SHARE;

  IF NOT FOUND OR v_challenge.status <> 'published'
     OR NOT v_challenge.enabled
     OR (v_challenge.starts_at IS NOT NULL AND now() < v_challenge.starts_at)
     OR (v_challenge.ends_at IS NOT NULL AND now() >= v_challenge.ends_at) THEN
    RAISE EXCEPTION 'This Creator Challenge is not currently available.';
  END IF;

  IF NOT (v_platform = ANY(v_challenge.platforms)) THEN
    RAISE EXCEPTION 'This platform is not accepted for this challenge.';
  END IF;

  -- Serialize submissions for this user and challenge.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(v_user_id::text || ':' || p_challenge_id::text, 0)
  );

  SELECT count(*) INTO v_submission_count
  FROM public.mining_creator_submissions
  WHERE user_id = v_user_id
    AND challenge_id = p_challenge_id
    AND status IN ('pending', 'approved');

  IF v_submission_count >= v_challenge.max_submissions_per_user THEN
    RAISE EXCEPTION 'You have reached the submission limit for this challenge.';
  END IF;

  INSERT INTO public.mining_creator_submissions (
    challenge_id, user_id, platform, content_url, content_title, notes
  )
  VALUES (
    p_challenge_id, v_user_id, v_platform, v_url,
    NULLIF(trim(p_content_title), ''),
    NULLIF(trim(p_notes), '')
  )
  RETURNING id INTO v_submission_id;

  RETURN jsonb_build_object(
    'success', true,
    'submissionId', v_submission_id,
    'status', 'pending'
  );
END;
$$;


CREATE OR REPLACE FUNCTION public.review_mining_creator_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_submission public.mining_creator_submissions%ROWTYPE;
  v_challenge public.mining_creator_challenges%ROWTYPE;
  v_campaign public.mining_campaign_settings%ROWTYPE;
  v_reward integer;
  v_ledger_rows integer;
  v_decision text := lower(trim(p_decision));
  v_reason text := NULLIF(trim(p_reason), '');
BEGIN
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE user_id = v_admin_id
      AND active = true
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Administrator access required.';
  END IF;

  IF v_decision IS NULL OR v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.';
  END IF;

  IF v_decision = 'rejected' AND v_reason IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required.';
  END IF;

  IF v_reason IS NOT NULL AND length(v_reason) > 1000 THEN
    RAISE EXCEPTION 'Review reason is too long.';
  END IF;

  SELECT * INTO v_submission
  FROM public.mining_creator_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Creator submission not found.';
  END IF;

  IF v_submission.status <> 'pending' THEN
    RAISE EXCEPTION 'This submission has already been reviewed.';
  END IF;

  SELECT * INTO v_challenge
  FROM public.mining_creator_challenges
  WHERE id = v_submission.challenge_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Creator Challenge not found.';
  END IF;

  IF v_decision = 'approved' THEN
    SELECT * INTO v_campaign
    FROM public.mining_campaign_settings
    WHERE id = true;

    IF NOT FOUND OR NOT v_campaign.enabled
       OR (v_campaign.starts_at IS NOT NULL AND now() < v_campaign.starts_at)
       OR (v_campaign.ends_at IS NOT NULL AND now() >= v_campaign.ends_at) THEN
      RAISE EXCEPTION 'Campaign is inactive. Approval and reward are locked.';
    END IF;

    v_reward := v_challenge.reward_points;

    IF v_reward <= 0 THEN
      RAISE EXCEPTION 'Challenge reward must be greater than zero.';
    END IF;

    INSERT INTO public.mining_points_ledger (
      user_id,
      mission_id,
      source_type,
      source_id,
      points_awarded,
      reward_snapshot,
      idempotency_key
    )
    VALUES (
      v_submission.user_id,
      NULL,
      'creator_submission',
      v_submission.id,
      v_reward,
      v_reward,
      'creator_submission:' || v_submission.id::text
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    GET DIAGNOSTICS v_ledger_rows = ROW_COUNT;

    IF v_ledger_rows <> 1 THEN
      RAISE EXCEPTION 'Reward ledger entry could not be recorded. Approval cancelled.';
    END IF;
  END IF;

  UPDATE public.mining_creator_submissions
  SET
    status = v_decision,
    review_reason = v_reason,
    reviewed_by = v_admin_id,
    reviewed_at = now()
  WHERE id = p_submission_id;

  INSERT INTO public.mining_admin_audit_log (
    admin_user_id,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values
  )
  VALUES (
    v_admin_id,
    'creator_submission_' || v_decision,
    'mining_creator_submission',
    p_submission_id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object(
      'status', v_decision,
      'reason', v_reason,
      'points_awarded', CASE WHEN v_decision = 'approved' THEN v_reward ELSE 0 END
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'submissionId', p_submission_id,
    'status', v_decision,
    'pointsAwarded', CASE WHEN v_decision = 'approved' THEN v_reward ELSE 0 END
  );
END;
$$;


REVOKE ALL ON FUNCTION public.submit_mining_creator_submission(
  uuid, text, text, text, text
) FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.submit_mining_creator_submission(
  uuid, text, text, text, text
) TO authenticated;

REVOKE ALL ON FUNCTION public.review_mining_creator_submission(
  uuid, text, text
) FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.review_mining_creator_submission(
  uuid, text, text
) TO authenticated;
