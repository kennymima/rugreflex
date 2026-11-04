-- REFLEX MINING: isolated database foundation
-- Existing RugReflex features and referral rewards remain untouched.

CREATE TABLE public.mining_campaign_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  enabled boolean NOT NULL DEFAULT false,
  starts_at timestamptz,
  ends_at timestamptz,
  release_time_utc time NOT NULL DEFAULT '00:00:00',
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mining_campaign_dates_valid
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

INSERT INTO public.mining_campaign_settings (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.mining_missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL,
  reward_points integer NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  enabled boolean NOT NULL DEFAULT true,
  approval_required boolean NOT NULL DEFAULT true,
  max_completions_per_user integer NOT NULL DEFAULT 1
    CHECK (max_completions_per_user > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.mining_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id uuid NOT NULL REFERENCES public.mining_missions(id),
  completion_key text NOT NULL,
  evidence_url text,
  platform text,
  description text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, mission_id, completion_key)
);

CREATE TABLE public.mining_daily_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publish_on date NOT NULL UNIQUE,
  question text NOT NULL,
  options jsonb NOT NULL,
  correct_option integer NOT NULL,
  explanation text NOT NULL,
  reward_points integer NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'archived')),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mining_question_options_valid
    CHECK (
      CASE
        WHEN jsonb_typeof(options) = 'array'
        THEN jsonb_array_length(options) >= 2
        ELSE false
      END
    ),
  CONSTRAINT mining_question_answer_valid
    CHECK (
      correct_option >= 0
      AND CASE
        WHEN jsonb_typeof(options) = 'array'
        THEN correct_option < jsonb_array_length(options)
        ELSE false
      END
    )
);

CREATE TABLE public.mining_daily_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.mining_daily_questions(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_option integer NOT NULL,
  is_correct boolean NOT NULL,
  points_awarded integer NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, user_id)
);

CREATE TABLE public.mining_points_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id uuid REFERENCES public.mining_missions(id),
  source_type text NOT NULL,
  source_id uuid,
  points_awarded integer NOT NULL CHECK (points_awarded > 0),
  reward_snapshot integer NOT NULL CHECK (reward_snapshot > 0),
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.mining_admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mining_submissions_user_idx
  ON public.mining_submissions(user_id, submitted_at DESC);

CREATE INDEX mining_submissions_review_idx
  ON public.mining_submissions(status, submitted_at);

CREATE INDEX mining_questions_schedule_idx
  ON public.mining_daily_questions(publish_on, status);

CREATE INDEX mining_answers_user_idx
  ON public.mining_daily_answers(user_id, answered_at DESC);

CREATE INDEX mining_ledger_user_idx
  ON public.mining_points_ledger(user_id, created_at DESC);

-- All Mining tables are accessed through authenticated server APIs.
-- No browser client receives direct access to protected answer keys or ledger writes.
ALTER TABLE public.mining_campaign_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_daily_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_daily_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_points_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Atomic daily answer verification and reward issuance.
-- Called through the authenticated user's Supabase session.
CREATE OR REPLACE FUNCTION public.submit_mining_daily_answer(
  p_user_id uuid,
  p_question_id uuid,
  p_selected_option integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_campaign public.mining_campaign_settings%ROWTYPE;
  v_question public.mining_daily_questions%ROWTYPE;
  v_answer_id uuid;
  v_correct boolean;
  v_points integer := 0;
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_now_time time := (now() AT TIME ZONE 'UTC')::time;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_user_id IS NULL OR p_question_id IS NULL OR p_selected_option IS NULL THEN
    RAISE EXCEPTION 'Missing answer information';
  END IF;

  SELECT * INTO v_campaign
  FROM public.mining_campaign_settings
  WHERE id = true;

  IF NOT FOUND OR NOT v_campaign.enabled
     OR (v_campaign.starts_at IS NOT NULL AND now() < v_campaign.starts_at)
     OR (v_campaign.ends_at IS NOT NULL AND now() >= v_campaign.ends_at) THEN
    RAISE EXCEPTION 'Mining campaign is not active';
  END IF;

  IF v_now_time < v_campaign.release_time_utc THEN
    RAISE EXCEPTION 'Today''s question is not available yet';
  END IF;

  SELECT * INTO v_question
  FROM public.mining_daily_questions
  WHERE id = p_question_id
    AND publish_on = v_today
    AND status = 'scheduled'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active question found for today';
  END IF;

  IF p_selected_option < 0
     OR p_selected_option >= jsonb_array_length(v_question.options) THEN
    RAISE EXCEPTION 'Invalid answer option';
  END IF;

  v_correct := p_selected_option = v_question.correct_option;

  INSERT INTO public.mining_daily_answers (
    question_id, user_id, selected_option, is_correct, points_awarded
  )
  VALUES (
    v_question.id, p_user_id, p_selected_option, v_correct,
    CASE WHEN v_correct THEN v_question.reward_points ELSE 0 END
  )
  ON CONFLICT (question_id, user_id) DO NOTHING
  RETURNING id INTO v_answer_id;

  IF v_answer_id IS NULL THEN
    RETURN jsonb_build_object('status', 'already_answered');
  END IF;

  IF v_correct AND v_question.reward_points > 0 THEN
    v_points := v_question.reward_points;

    INSERT INTO public.mining_points_ledger (
      user_id, source_type, source_id, points_awarded,
      reward_snapshot, idempotency_key
    )
    VALUES (
      p_user_id, 'daily_question', v_question.id, v_points,
      v_points, 'daily-question:' || v_question.id::text || ':' || p_user_id::text
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'answered',
    'correct', v_correct,
    'points_awarded', v_points,
    'explanation', v_question.explanation
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_mining_daily_answer(uuid, uuid, integer)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.submit_mining_daily_answer(uuid, uuid, integer)
  TO authenticated;
