// Signal workspaces: which library and inspector tools each one shows, and its default panel sizes.
// Every editor tab must belong to at least one workspace (tests/signal.test.mjs checks this).
export const workspaces = [
  {id:'cut', label:'Cut', icon:'autocut', library:['media', 'autocut', 'motion'], inspector:['generate', 'edit'], hint:'Assemble fast: media, auto edit, script to reel'},
  {id:'edit', label:'Edit', icon:'edit', library:['media', 'titles', 'graphics', 'creative'], inspector:['edit', 'effects', 'person'], hint:'Timeline, titles, captions, layers and effects'},
  {id:'motion', label:'Motion', icon:'fusion', library:['motion', 'graphics', 'titles'], inspector:['fusion', 'effects', 'person'], hint:'Transform, keyframes and motion graphics'},
  {id:'color', label:'Color', icon:'color', library:['media'], inspector:['color', 'effects'], hint:'Grade with wheels, looks and live scopes'},
  {id:'sound', label:'Sound', icon:'audio', library:['creative', 'media'], inspector:['audio'], hint:'Mix, loudness, silences and beat sync'},
  {id:'deliver', label:'Deliver', icon:'deliver', library:['media'], inspector:['deliver'], hint:'Render settings and export'},
];
// Panel widths per workspace (px) and timeline height; the user's drags are saved on top of these.
export const defaults = {cut:[280, 340, 236], edit:[280, 340, 270], motion:[280, 360, 270], color:[240, 420, 200], sound:[280, 400, 270], deliver:[260, 380, 200]};
