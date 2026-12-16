// Content for the keyword landing pages and guides. Run `node scripts/gen-seo-pages.mjs` to regenerate the HTML.
// Claims here must match what the product really does. Hosted transcription is not live yet, so captions copy says so.

export const pages = [
  {
    slug: 'auto-captions', kind: 'tool', template: 'clean-podcast',
    title: 'Auto Captions for Reels, Shorts & TikTok – Animated Subtitles | Style My Video',
    description: 'Add animated captions to Reels, Shorts and TikTok in your browser. 15 caption styles, keyword highlights, karaoke pills, custom fonts and SRT import. Free to try.',
    h1: 'Auto captions and animated subtitles for short videos',
    lede: 'Captions keep people watching with the sound off. Style My Video gives you word-by-word animated subtitles in 15 styles, with keyword colours, your own fonts and safe-zone checks for Reels, Shorts and TikTok.',
    keywords: 'auto captions, add subtitles to video, animated captions, caption generator, reels captions',
    sections: [
      ['How it works', ['Import your clip and add subtitles. You can import an SRT file, or transcribe on your own computer with the local app. Transcription in the hosted web version is coming soon.', 'Pick a caption style: karaoke pill, bold pop, blur-in serif, typewriter, glitch and more. One tap restyles every caption.', 'Fix any word or its timing in the word timing editor, then check the safe-zone guide so captions never sit under platform buttons.']],
      ['What you get', ['15 animated caption styles with per-word pops, blurs, slides and highlights', 'Automatic keyword colours and emphasis, plus your own accent colour', 'Captions that follow the speaker\'s head, or sit behind them using background removal', 'Custom fonts: 12 open-licence fonts included, or upload your own', 'Safe-zone guides for Reels, Shorts and TikTok with one-click auto-fit']],
    ],
    faq: [
      ['Does Style My Video transcribe speech automatically?', 'Today you can import SRT subtitles in the browser, or transcribe locally with the desktop setup using the Whisper models. Hosted one-click transcription is on the roadmap.'],
      ['Can I change the caption font and colours?', 'Yes. Every caption style has editable font, size, colours, outline, shadow, animation and position, and you can save a look as your own template.'],
      ['Are the captions burned into the exported video?', 'Yes. Captions are rendered into the exported MP4 or WebM so they look the same on every platform.'],
    ],
    related: ['caption-styles', 'reels-editor', 'silence-remover'],
  },
  {
    slug: 'caption-styles', kind: 'tool', template: 'kinetic-poster',
    title: 'Caption Styles & Kinetic Text Presets for Video | Style My Video',
    description: 'Browse animated caption styles and kinetic text presets: karaoke pill, typewriter, glitch, neon, curved italic and more. Open any style in the editor with one click.',
    h1: 'Animated caption styles and kinetic text presets',
    lede: 'Pick a look, not a pile of keyframes. Each preset sets the font, animation, keyword highlight and position together, and you can still change every detail afterwards.',
    keywords: 'caption styles, kinetic text, animated text for video, subtitle styles, text animation presets',
    sections: [
      ['The caption presets', ['Bold pop: heavy type that pops in on every word, with keyword colour', 'Blur serif: soft blur-in with an elegant serif', 'Karaoke pill: a highlighted pill that follows the spoken word', 'Typewriter: letters typed out with a blinking cursor', 'Condensed red: tall condensed caps for punchy statements', 'Curved italic: text on an arc with italic emphasis', 'Neon, outline, marker, wave and glitch for louder edits', 'Lower third and one-word styles for interviews and quotes']],
      ['Make it yours', ['Change the font from 12 included open-licence families or upload your own', 'Animate per word: pop, blur, rise, drop, slide, scale, fade, typewriter, wave, flip or glitch', 'Add pills, underlines, boxes, glow sweeps and highlights behind keywords', 'Bend text along an arc, wave or circle', 'Save your favourite as a template and reuse it on every video']],
    ],
    faq: [
      ['What is kinetic text?', 'Kinetic text is animated typography where words move, scale or change as they are spoken. It is common in short-form videos because it holds attention.'],
      ['Can I use my brand font and colours?', 'Yes. Upload a font file and set your accent colour in the brand kit, then apply it to every caption, text layer and outro in one click.'],
      ['Do the styles work on vertical video?', 'Yes. Presets are built for 9:16, and you can switch to 1:1 or 16:9 at any time.'],
    ],
    related: ['auto-captions', 'reels-editor', 'beat-sync'],
  },
  {
    slug: 'remove-video-background', kind: 'tool', template: 'pop-poster',
    title: 'Remove Video Background Online – Person Cut-Out Editor | Style My Video',
    description: 'Cut yourself out of a video, blur or replace the background, put text behind you and make stickers, all in your browser. No green screen needed.',
    h1: 'Remove or replace a video background, no green screen',
    lede: 'Style My Video separates the person from the background in real time, right on your device. Blur it, swap it for a colour or picture, or slide big type behind you for the classic depth look.',
    keywords: 'remove video background, background remover video, cut out person video, text behind person video, blur video background',
    sections: [
      ['What you can do with the cut-out', ['Blur the background for a portrait look, or turn it black and white', 'Replace it with a solid colour, a studio gradient or your own picture', 'Place giant text behind the speaker so it looks 3D', 'Fill the person with a flat colour for a poster silhouette', 'Make a die-cut sticker from any frame and drop it into your edit']],
      ['Private and fast', ['The cut-out runs on your device, so your footage is not uploaded to edit it', 'Matte edges are softened and held for a moment if a frame is missed, to avoid flicker', 'Combine it with head tracking so captions and graphics follow the face']],
    ],
    faq: [
      ['Do I need a green screen?', 'No. The person detection works on ordinary footage. Clear lighting and a visible subject give the cleanest edges.'],
      ['Is my video uploaded to a server?', 'No. Editing and the cut-out run in your browser on your own device.'],
      ['Can I put text behind a person in a video?', 'Yes. Turn on person isolation, choose "place text behind person" and add a caption or text layer. It sits between the background and you.'],
    ],
    related: ['reels-editor', 'caption-styles', 'auto-captions'],
  },
  {
    slug: 'reels-editor', kind: 'tool', template: 'showcase',
    title: 'Online Reels, Shorts & TikTok Video Editor | Style My Video',
    description: 'Edit vertical videos for Instagram Reels, YouTube Shorts and TikTok online. One-click styles, animated captions, safe-zone guides, beat sync and background removal.',
    h1: 'A video editor built for Reels, Shorts and TikTok',
    lede: 'Everything short-form creators fight with, in one browser tab: vertical framing, animated captions, quick cuts, sound effects and safe zones that keep your text out of the buttons.',
    keywords: 'reels editor, shorts editor, tiktok video editor online, vertical video editor, edit reels online free',
    sections: [
      ['Made for vertical video', ['Switch between 9:16, 1:1 and 16:9 and keep your edit', 'Safe-zone overlay for Reels, Shorts and TikTok, with caption auto-fit', 'Before and after cards, raw vs edited split screens and picture-in-picture phones for tutorials', 'Seven one-click style templates you can fully edit afterwards']],
      ['Speed up your edit', ['Remove silences automatically for tight jump cuts', 'Find the beat and snap cuts and sound effects to it', 'Transitions like whip pans, glitch, flash and zoom blur', 'Stackable looks: halftone, RGB split, film grain, duotone', 'Export MP4 or WebM at up to 1080p']],
    ],
    faq: [
      ['Is the Reels editor free?', 'There is a free plan with 2 minutes in the editor each day and all styles included. Unlimited editing plans are coming soon.'],
      ['Do I need to install anything?', 'No. It runs in a modern desktop browser such as Chrome or Edge.'],
      ['Can I edit TikTok and YouTube Shorts too?', 'Yes. The same 9:16 project works for all three, and the safe-zone guide shows each platform\'s interface areas.'],
    ],
    related: ['auto-captions', 'beat-sync', 'silence-remover'],
  },
  {
    slug: 'silence-remover', kind: 'tool', template: 'clean-podcast',
    title: 'Silence Remover – Auto Jump Cuts for Talking Videos | Style My Video',
    description: 'Remove silences and dead air from talking-head videos automatically. Set the loudness threshold and breathing room, and captions follow the cuts.',
    h1: 'Remove silences and dead air automatically',
    lede: 'Jump cuts make talking videos feel fast. Style My Video listens to the audio, finds the pauses and cuts them out in one click, then closes the gaps on the timeline.',
    keywords: 'silence remover, remove silence from video, auto jump cut, remove pauses video, cut dead air',
    sections: [
      ['How it works', ['Open the Audio tab and choose how quiet counts as silence, the shortest gap to cut and how much breathing room to keep.', 'Press "Find and remove silences". Clips are split at every pause and the gaps are closed.', 'Captions, graphics and sound effects move with the cut, and Undo restores the original instantly.']],
      ['Why it helps', ['Tighter pacing keeps viewers watching longer', 'Breathing room stops cuts sounding choppy', 'Works on the audio of every video clip in the timeline', 'The analysis runs on your device, so your footage stays private']],
    ],
    faq: [
      ['Will it cut words by mistake?', 'It only cuts stretches quieter than your threshold and longer than your minimum gap, and keeps a little room on each side. You can undo and adjust the settings.'],
      ['Does it work with background music?', 'It detects loudness, so steady music under speech can hide pauses. Lower the music or cut silences before adding it.'],
      ['Can I fine-tune the cuts afterwards?', 'Yes. The result is normal clips on the timeline that you can trim, move or delete.'],
    ],
    related: ['auto-captions', 'reels-editor', 'beat-sync'],
  },
  {
    slug: 'beat-sync', kind: 'tool', template: 'kinetic-poster',
    title: 'Beat Sync Video Editor – Cut to the Music | Style My Video',
    description: 'Detect the beat in your music and snap cuts, text pops, flashes and sound effects to it. Make music-driven shorts in your browser.',
    h1: 'Cut your video to the beat',
    lede: 'Edits feel better when everything hits on the beat. Style My Video finds the hits in your audio, marks them on the timeline and snaps your cuts, text and effects to them.',
    keywords: 'beat sync video editor, cut video to music, beat detection video, sync cuts to beat, music video editor online',
    sections: [
      ['Beat-driven editing', ['Detect audio onsets from your clips or an imported music file', 'See markers on the ruler and an estimated tempo', 'Snap titles, graphics and sound effects to the nearest beat', 'Add a sound effect or a white flash on every beat in one click']],
      ['Polish the mix', ['Master loudness presets: natural, punchy or hot', 'Fade music in and out, and duck it under captions', 'Waveforms on the timeline show where the hits are', 'Add an outro sting after the music fades']],
    ],
    faq: [
      ['What audio can I use?', 'Import MP3, WAV, M4A, AAC, OGG or FLAC, or use the sound in your video clips.'],
      ['Is the beat detection exact?', 'It finds strong hits and works best with clear rhythms. You can adjust anything by hand afterwards.'],
      ['Can I use copyrighted music?', 'Only music you have the rights to use. Check the licence for each platform before you publish.'],
    ],
    related: ['reels-editor', 'caption-styles', 'silence-remover'],
  },
];

export const guides = [
  {
    slug: 'reels-safe-zones', kind: 'guide', template: 'showcase',
    title: 'Reels, Shorts & TikTok Safe Zones: Where to Put Captions | Style My Video',
    description: 'Where captions and logos are hidden by buttons on Instagram Reels, YouTube Shorts and TikTok, with simple margins to follow and a free overlay tool.',
    h1: 'Safe zones for Reels, Shorts and TikTok',
    lede: 'Every short-video app covers part of the frame with buttons, usernames and descriptions. Text placed there gets hidden. Here is how to plan around it.',
    keywords: 'reels safe zone, tiktok safe zone, youtube shorts safe zone, caption placement, vertical video margins',
    sections: [
      ['The simple rules', ['Keep important text out of the top ~12% and the bottom ~20–24% of a 9:16 frame', 'Leave the right edge clear (about 13–15%) in the lower half, where the like and share buttons sit', 'Keep side margins of at least 4–8% so captions are not cropped on narrow phones', 'Put captions in the middle third when in doubt']],
      ['Check it in the editor', ['Open a 9:16 project in Style My Video and choose a platform in "Safe zones"', 'Red bands show areas the app interface may cover', 'Turn on Auto-fit so captions slide into the safe area automatically']],
      ['Good to know', ['Exact positions change when apps update, so treat these numbers as approximate', 'Test on a real phone before publishing important posts']],
    ],
    faq: [
      ['Are these exact measurements?', 'No. They are practical approximations. Platforms change their interfaces, so the overlay is a guide rather than an official spec.'],
      ['Which platform has the biggest unsafe area?', 'TikTok usually covers the most at the bottom because of the caption and sound bar, so designing for it keeps you safe elsewhere.'],
    ],
    related: ['reels-editor', 'auto-captions', 'caption-styles'],
  },
  {
    slug: 'best-caption-fonts', kind: 'guide', template: 'kinetic-poster',
    title: 'Best Caption Fonts for Reels and Shorts (Free & Open Licence) | Style My Video',
    description: 'A short guide to readable, free caption fonts for vertical video, with when to use each one: Inter, Anton, Bebas Neue, Oswald, Instrument Serif and more.',
    h1: 'Best free caption fonts for short videos',
    lede: 'Caption fonts have one job: be readable in a second on a small screen. These open-licence fonts are included in Style My Video and work well for short-form video.',
    keywords: 'best caption fonts, fonts for reels, free fonts for video captions, subtitle fonts, tiktok fonts',
    sections: [
      ['Fonts that work', ['Inter (heavy): clean and neutral, a safe default for talking videos', 'Anton and Bebas Neue: tall condensed caps for punchy hooks and titles', 'Oswald: condensed with more weight options, good for subtitles and lower thirds', 'Archivo Black: wide and bold for single-word emphasis', 'Instrument Serif and Playfair Display: elegant italics for emphasis words and cinematic looks', 'Permanent Marker and Caveat Brush: handwritten energy for accents and doodles']],
      ['Tips for readable captions', ['Use one main font and one accent font at most', 'Add a thin outline or shadow so text stays readable on busy footage', 'Keep lines short: 2–5 words at a time', 'Highlight one keyword per line with colour, not five']],
    ],
    faq: [
      ['Can I use my own font?', 'Yes. Upload a .woff2, .woff, .ttf or .otf file and it appears in every text and caption style.'],
      ['Are the included fonts free for commercial use?', 'They are open-licence fonts (SIL Open Font License or Apache 2.0). The licence texts are in the project\'s font folder.'],
    ],
    related: ['caption-styles', 'auto-captions', 'reels-editor'],
  },
];
