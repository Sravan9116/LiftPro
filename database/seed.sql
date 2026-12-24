-- ============================================================================
-- LAVISH — Customized Elevator Solutions
-- Initial Seed Data (seed.sql)
-- Note: base_price is intentionally NULL until configured by an Administrator
--       so no fabricated pricing is displayed.
-- ============================================================================

INSERT INTO public.company_settings (
    company_name,
    support_email,
    support_phone,
    office_address,
    email_notifications
)
SELECT
    'LAVISH — Customized Elevator Solutions',
    'support@lavishlifts.com',
    '',
    '',
    true
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings);

INSERT INTO public.lift_models (
    model_slug,
    model_name,
    category,
    description,
    capacity,
    speed,
    floors_supported,
    door_configuration,
    available_finishes,
    base_price,
    pricing_rules,
    specifications,
    availability_status,
    sort_order
)
VALUES
(
    'luxury-residential',
    'Luxury Residential Elevator',
    'Residential',
    'Whisper-quiet architectural home elevator crafted with bespoke cabin veneers, warm recessed LED lighting, and smooth variable-frequency drive leveling.',
    '4 – 6 Passengers (320 – 480 kg)',
    '0.4 – 1.0 m/s',
    'G+1 to G+6',
    'Automatic Centre Opening / Swing',
    '["Champagne Gold", "Stainless Steel", "Matte Black", "Wood Finish", "Warm Stone"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Gearless PMSM / Home Traction", "pit_depth": "250 mm - 450 mm", "headroom": "2800 mm", "power_supply": "Single / Three Phase", "noise_level": "< 48 dBA"}'::jsonb,
    'Available',
    1
),
(
    'commercial-passenger',
    'Commercial Passenger Elevator',
    'Commercial',
    'High-efficiency passenger elevator engineered for corporate towers, retail complexes, and high-traffic commercial lobbies with destination dispatch support.',
    '8 – 16 Passengers (630 – 1200 kg)',
    '1.0 – 2.5 m/s',
    'G+4 to G+35',
    'Automatic Centre Opening',
    '["Brushed Silver", "Stainless Steel", "Matte Black", "Mirror Finish"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "High-Efficiency Gearless VVVF", "pit_depth": "1400 mm", "headroom": "4200 mm", "safety": "ARD & Overload Sensor", "control": "Group Duplex / Triplex"}'::jsonb,
    'Available',
    2
),
(
    'glass-panoramic',
    'Glass Panoramic Elevator',
    'Architectural',
    'Laminated structural glass observation cabin delivering unobstructed 270-degree atrium views with precision-machined stainless steel frames.',
    '6 – 13 Passengers (480 – 1000 kg)',
    '1.0 – 1.75 m/s',
    'G+2 to G+20',
    'Automatic Glass Centre Opening',
    '["Glass Finish", "Champagne Gold", "Brushed Silver", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"glass": "10+10mm Laminated Safety Glass", "drive": "Gearless Traction", "lighting": "Perimeter Ambient LED", "shaft": "Exposed Structural Steel"}'::jsonb,
    'Available',
    3
),
(
    'hospital-elevator',
    'Hospital Elevator',
    'Healthcare',
    'Deep-cabin stretcher elevator featuring ultra-smooth jerk-free acceleration, antibacterial stainless steel walls, and priority emergency floor bypass.',
    '13 – 26 Passengers / Stretcher (1000 – 2000 kg)',
    '1.0 – 1.75 m/s',
    'G+2 to G+24',
    'Wide Two-Speed Side / Centre Opening',
    '["Antibacterial Stainless Steel", "Brushed Silver", "Warm LED Ceiling"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"cabin_depth": "2400 mm Stretcher Ready", "leveling_accuracy": "+/- 2 mm", "emergency": "Hospital Priority Key & ARD", "flooring": "Seamless Anti-Skid Vinyl"}'::jsonb,
    'Available',
    4
),
(
    'industrial-freight',
    'Industrial Freight Elevator',
    'Industrial',
    'Heavy-duty goods and freight lift built with reinforced checker-plate flooring, collision bumpers, and high-torque traction for factories and warehouses.',
    '1500 – 5000 kg',
    '0.5 – 1.0 m/s',
    'G+1 to G+12',
    'Heavy-Duty Vertical Bi-Parting / Side Opening',
    '["Reinforced Painted Steel", "Stainless Steel", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"cabin": "Reinforced Steel Plate", "floor": "Anti-Slip Checker Plate", "load_protection": "Dual Load Cell Sensor", "doors": "Heavy Duty Collapsible / Bi-Parting"}'::jsonb,
    'Available',
    5
),
(
    'capsule-elevator',
    'Capsule Elevator',
    'Architectural',
    'Curved architectural capsule elevator designed for luxury hotels, shopping malls, and iconic facades with sculpted panoramic glazing.',
    '8 – 13 Passengers (630 – 1000 kg)',
    '1.0 – 2.0 m/s',
    'G+2 to G+25',
    'Automatic Curved / Centre Opening',
    '["Champagne Gold", "Glass Finish", "Mirror Finish", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"shape": "3-Side / 5-Side Curved Capsule", "lighting": "Architectural RGBW / Warm LED", "drive": "Gearless PMSM", "facade": "Indoor & Weatherproof Exterior"}'::jsonb,
    'Available',
    6
),
(
    'hydraulic-elevator',
    'Hydraulic Elevator',
    'Low-Rise',
    'Dependable hydraulic lift engineered for low-rise villas, showrooms, and heritage retrofits requiring minimal overhead clearance and smooth soft-start valves.',
    '4 – 10 Passengers (320 – 800 kg)',
    '0.3 – 0.63 m/s',
    'G+1 to G+5',
    'Automatic Side / Centre Opening',
    '["Wood Finish", "Stainless Steel", "Champagne Gold", "Marble Flooring"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Low-Noise Submersible Hydraulic", "headroom": "Compact Low-Headroom", "safety": "Rupture Valve & Manual Lowering", "machine_space": "Remote Compact Cabinet"}'::jsonb,
    'Available',
    7
),
(
    'machine-room-less',
    'Machine Room Less Elevator',
    'MRL',
    'Space-saving MRL traction system integrating a compact permanent-magnet gearless machine directly inside the hoistway for maximum usable rooftop space.',
    '6 – 16 Passengers (480 – 1200 kg)',
    '1.0 – 2.0 m/s',
    'G+2 to G+28',
    'Automatic Centre Opening',
    '["Brushed Silver", "Matte Black", "Stainless Steel", "Granite Flooring"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Hoistway-Mounted Gearless PMSM", "energy_saving": "Regenerative VVVF Drive", "machine_room": "Not Required (MRL)", "safety": "Full EN81 / IS14665 Compliance"}'::jsonb,
    'Available',
    8
)
ON CONFLICT (model_slug) DO UPDATE SET
    model_name = EXCLUDED.model_name,
    category = EXCLUDED.category,
    description = EXCLUDED.description,
    capacity = EXCLUDED.capacity,
    speed = EXCLUDED.speed,
    floors_supported = EXCLUDED.floors_supported,
    door_configuration = EXCLUDED.door_configuration,
    available_finishes = EXCLUDED.available_finishes,
    specifications = EXCLUDED.specifications,
    availability_status = EXCLUDED.availability_status,
    sort_order = EXCLUDED.sort_order;
