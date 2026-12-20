// Media-dependent editor operations deliberately stay on the device with its footage.
export const editorActions = {
  import_media:{label:'Import media',tab:'media',control:'import',detail:'Choose local video, images, audio or fonts.'},
  import_project:{label:'Open project file',tab:'graphics',button:'Open project file',detail:'Open a .smv.json project and relink local media.'},
  save_project:{label:'Save project file',tab:'graphics',button:'Save project file (.json)',detail:'Save a project backup on this device.'},
  import_captions:{label:'Import SRT captions',tab:'titles',control:'captions',detail:'Choose an SRT subtitle file.'},
  transcribe:{label:'Transcribe speech',tab:'titles',control:'auto-captions',detail:'Requires the local transcription engine and video with audio.'},
  generate:{label:'Generate video',tab:'generate',control:'generate-submit',detail:'Requires a configured generation engine; enter a prompt and review the request.'},
  creative_assets:{label:'Browse creative assets',tab:'creative',control:'creative-search',detail:'Search the local, license-filtered asset library.'},
  detect_onsets:{label:'Detect audio onsets',tab:'audio',button:'Detect audio onsets',detail:'Analyzes the source audio locally.'},
  remove_silences:{label:'Find and remove silences',tab:'audio',button:'Find and remove silences',detail:'Analyzes source speech and cuts quiet ranges; review the result with Undo available.'},
  pick_face:{label:'Pick face in preview',tab:'person',button:'Pick face in preview',detail:'Select a clip and enable tracking before choosing the face.'},
  make_sticker:{label:'Make subject sticker',tab:'person',button:'Make sticker from this frame',detail:'Select an isolated person and a frame in the editor.'},
  import_lut:{label:'Import 3D LUT',tab:'color',button:'Import .cube LUT',detail:'Choose the LUT file on the device with the media.'},
  export_lut:{label:'Export 3D LUT',tab:'color',button:'Export grade as .cube',detail:'Select a graded clip and export its LUT.'},
  render:{label:'Render video',tab:'deliver',button:'Render video',detail:'Review export settings and render using your local media.'},
};
export function editorActionUrl(base, action){
  if(!Object.hasOwn(editorActions,action))throw Error('Unknown editor action.');
  const url=new URL('/studio.html',base);url.hash='action='+encodeURIComponent(action);return url.href;
}
export function readEditorAction(hash){const key=new URLSearchParams(hash.replace(/^#/, '')).get('action');return Object.hasOwn(editorActions,key)?editorActions[key]:null;}
