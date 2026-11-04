CREATE OR REPLACE FUNCTION public.review_mining_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_submission public.mining_submissions%ROWTYPE;
  v_reward integer := 0;
  v_now timestamptz := now();
BEGIN
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Authentication required.'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = v_admin_id
      AND active = true
      AND role = 'admin'
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Administrator access required.'
    );
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid review decision.'
    );
  END IF;

  SELECT *
  INTO v_submission
  FROM public.mining_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Submission not found.'
    );
  END IF;

  IF v_submission.status <> 'pending' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'This submission has already been reviewed.'
    );
  END IF;

  IF p_decision = 'approved' THEN
    SELECT reward_points
    INTO v_reward
    FROM public.mining_missions
    WHERE id = v_submission.mission_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Mission configuration not found.'
      );
    END IF;

    IF v_reward > 0 THEN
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
        v_submission.mission_id,
        'mission_submission',
        v_submission.id,
        v_reward,
        v_reward,
        'mission_submission:' || v_submission.id::text
      )
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
  END IF;

  UPDATE public.mining_submissions
  SET
    status = p_decision,
    reviewed_by = v_admin_id,
    reviewed_at = v_now
  WHERE id = v_submission.id;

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
    'mission_submission_' || p_decision,
    'mining_submission',
    v_submission.id,
    jsonb_build_object(
      'status', v_submission.status
    ),
    jsonb_build_object(
      'status', p_decision,
      'points_awarded',
        CASE WHEN p_decision = 'approved' THEN v_reward ELSE 0 END,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'submissionId', v_submission.id,
    'status', p_decision,
    'pointsAwarded',
      CASE WHEN p_decision = 'approved' THEN v_reward ELSE 0 END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_mining_submission(uuid, text, text)
FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.review_mining_submission(uuid, text, text)
TO authenticated;
