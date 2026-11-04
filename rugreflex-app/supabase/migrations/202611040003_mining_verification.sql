-- REFLEX Mining verification configuration

ALTER TABLE public.mining_missions
ADD COLUMN verification_mode text NOT NULL DEFAULT 'manual'
CHECK (verification_mode IN ('automatic', 'hybrid', 'manual'));

ALTER TABLE public.mining_missions
ADD COLUMN verification_provider text NOT NULL DEFAULT 'manual'
CHECK (verification_provider IN (
  'manual',
  'internal',
  'telegram',
  'discord',
  'x',
  'other'
));

ALTER TABLE public.mining_missions
ADD COLUMN verification_config jsonb NOT NULL DEFAULT '{}'::jsonb
CHECK (jsonb_typeof(verification_config) = 'object');

-- Existing missions remain manual until explicitly configured.
