# Memory Museum

Landing page: choose **Player** (pick male or female, enter a name, walk in) or **Admin** (ID + password, then a top view of the whole museum where you upload photos, videos and notes).

## Run it
    npm install
    ADMIN_ID=yourid ADMIN_PASSWORD=a-strong-password npm start

Defaults if you set nothing: ID `admin`, password `changeme`. Change them before going live.

- Players: http://localhost:3000
- Admin:   same page, tap "Admin login"

Only 2 players fit at once. The admin only watches and is not counted.

## Admin top view
Drag to move, pinch or scroll to zoom. Tap a pad beside a wall (L1, L2 = left wall, R1, R2 = right wall, F1, F2 = front wall) to set that frame: photo, video or a written note, plus a caption. Gold pads are empty, green pads are filled. Live player positions show on the map.

## Put it on your domain
1. Use a host that runs Node.js (a small VPS, Render or Railway). Plain website hosting will not work, since multiplayer needs a live server.
2. Upload the folder, run `npm install`, start with `ADMIN_ID=... ADMIN_PASSWORD=... pm2 start server.js`.
3. Point your domain's A record to the server and add HTTPS (nginx + certbot). Include in nginx:

       proxy_pass http://localhost:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       client_max_body_size 100m;

4. On Render / Railway attach a persistent disk to `uploads` and `data`, or uploads vanish on redeploy.

## Realistic characters (free)
The game works out of the box with built-in figures. For real human bodies and faces, put free models in `public/models/`:

Easiest: Mixamo (free Adobe account, mixamo.com)
1. On Mixamo, pick a realistic man in the Characters tab, then open the Animations tab.
2. Search **Idle**, pick any calm one, download **FBX Binary, With Skin** and save it as `male_idle.fbx`.
3. Search **Walking**, tick **In Place**, download **FBX Binary, Without Skin** and save it as `male_walk.fbx`.
4. Repeat with a woman for `female_idle.fbx` and `female_walk.fbx`.
Use the same character for the idle and the walk of each person.

Or: any rigged human `.glb` that has idle and walk animations, saved as `male.glb` and `female.glb`.

Anything missing falls back to the built-in figure, so you can add one at a time. Refresh the page after adding files.

## Free assets the museum loads
- Wood floor textures from the three.js examples (jsDelivr CDN). If they cannot load, the built-in plank texture is used.
- three.js add-ons (model loaders, reflections) from the jsDelivr CDN.
- Sounds are generated in the browser, so there are no audio files.
