-- ============================================================================
-- LAVISH — Customized Elevator Solutions
-- Additive Migration 001: 3D Showroom GLB Paths & Customization Metadata
-- Safe to run repeatedly; preserves all existing customer and lift records.
-- ============================================================================

ALTER TABLE public.lift_customizations
    ADD COLUMN IF NOT EXISTS design_name TEXT,
    ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_lift_customizations_updated_at ON public.lift_customizations;
CREATE TRIGGER trg_lift_customizations_updated_at
    BEFORE UPDATE ON public.lift_customizations
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Populate real Blender GLB asset paths on existing lift_models rows
UPDATE public.lift_models
SET model_3d_url = '/frontend/models/' || model_slug || '.glb'
WHERE model_slug IN (
    'luxury-residential',
    'commercial-passenger',
    'glass-panoramic',
    'hospital-elevator',
    'industrial-freight',
    'capsule-elevator',
    'hydraulic-elevator',
    'machine-room-less'
)
AND (model_3d_url IS NULL OR model_3d_url = '');
