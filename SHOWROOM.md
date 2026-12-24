# LAVISH — Customized Elevator Solutions (3D Architectural Showroom)

## Architecture & Assets
- **Main Continuous 3D Experience (`/`)**: `index.html` powered by Three.js WebGL2 (`frontend/vendor/three/`), GSAP + ScrollTrigger, Lenis smooth scrolling, KTX2 PBR textures, HDRI + PMREM reflections, UnrealBloom post-processing, and Web Audio acoustic synthesis (`frontend/js/showroom/`).
- **Blender Source Files (`design/blends/*.blend`) & Optimized Draco GLBs (`frontend/models/*.glb`)**:
  - `showroom_lobby_shaft.glb` — 8-floor architectural hoistway, marble lobby, LOP call station, guide rails, traction deck, and rooftop terrace.
  - 8 specialized elevator classes (`luxury-residential.glb`, `commercial-passenger.glb`, `glass-panoramic.glb`, `hospital-elevator.glb`, `industrial-freight.glb`, `capsule-elevator.glb`, `hydraulic-elevator.glb`, `machine-room-less.glb`).
- **PBR Textures (`frontend/textures/pbr/*.ktx2` & `*.png`) and HDRIs (`frontend/textures/hdri/*.hdr`)**: Generated via `design/pbr_textures.py`.

## Regenerating 3D Assets in Blender 5.3+
1. Regenerate PBR textures and HDRI maps:
   `"C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" design/pbr_textures.py`
2. Rebuild `.blend` files and Draco-compressed `.glb` exports:
   `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P design/build_showroom_assets.py`

## Running the Full-Stack Application
1. Install backend dependencies: `cd backend && npm install`
2. Copy `.env.example` to `backend/.env` and configure Supabase / SMTP / Razorpay credentials.
3. Run database schema & additive migration (`database/migrations/001_showroom_3d_enhancements.sql`) in Supabase SQL Editor or via `node backend/scripts/migrate.js`.
4. Start the Express server: `cd backend && npm start` (default `http://localhost:5000`).
