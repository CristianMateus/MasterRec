# B-roll Studio

B-roll Studio is a local Windows app for building and playing looping B-roll sequences behind your OBS scene.

## Start the studio

Double-click **Start Studio.cmd** and keep its console open while using the app. If your browser doesn't open, visit `http://127.0.0.1:4783/`. The launcher uses Node.js 20 or later and can also use the Node runtime bundled with Codex.

1. Rename **My channel** or use the plus button beside the channel picker to add a channel. Use the plus button beside **Sections** to create a reusable sequence.
2. Drop images and videos into **Media sequence** or use **Add media**. Use the arrows beside each clip to set its order.
3. Pick a transition and motion effect, then set the maximum clip length, transition time, and framing. Photos stay on screen for the chosen length. Videos play muted and advance at their end or at the chosen limit, whichever comes first.
4. Click **Take live** to start the first clip and loop the section. Use the program monitor to pause, resume, stop, or jump between clips. Editing a section while it plays is safe. Click **Take live** again to send the updated version from the beginning.

## Add the background in OBS

1. Click **Copy OBS URL** in the studio.
2. Add a **Browser** source in OBS. Leave **Local file** unchecked and paste `http://127.0.0.1:4783/output` into **URL**.
3. Set **Width** and **Height** to match your OBS canvas, such as 1920 × 1080 for a landscape scene or 1080 × 1920 for a vertical scene. Move the source below your camera and overlays in the Sources list.

**Open output** launches a dedicated Microsoft Edge window with background throttling disabled for B-roll. Double-click inside the window to go fullscreen. For **Window Capture**, keep this window open. For a feed that works even if you minimize or close the output window, use **Browser** as described above. Leave **Shutdown source when not visible** and **Refresh browser when scene becomes active** unchecked to keep the source loaded when switching scenes. The output displays black on standby.

See the [OBS Browser Source guide](https://obsproject.com/kb/browser-source) for source settings.

## Local media

The studio saves channels, sections, and imported copies of your files under `.broll-data` in the app folder. Removing a row takes it out of the sequence. The imported copy remains on disk. The studio runs on the same computer as OBS.

Images can be JPEG, PNG, WebP, GIF, AVIF, or BMP. Video decoding depends on the browser and the file's codec. Use WebM if a video plays in your browser but fails in the OBS Browser source. The per-file import limit is 2 GB.
