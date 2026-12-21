// The project app's screens: a live preview on the left, one task at a time on the right, the timeline below.
// Every panel keeps its own id, so project-widget.js fills them wherever they are placed.
export function installProjectShell({onTool, onImport, onDevice, onDemo}) {
  const $ = id => document.getElementById(id), make = (tag, cls, text) => Object.assign(document.createElement(tag), {className:cls, textContent:text || ''});
  // Each task, and the tool whose full set of options sits under it.
  const tasks = [['Prompt', 'edit_project_settings'], ['Cut', 'edit_timeline'], ['Text', 'edit_text_and_captions'], ['Motion', 'edit_layers'], ['Colour', 'edit_clip_look'], ['Sound', 'edit_audio'], ['Check', 'edit_project_settings'], ['All tools', '']];
  const rail = $('tasks'), panes = [...document.querySelectorAll('[data-pane]')], options = $('options'), dock = $('dock');
  for (const [name, tool] of tasks) { const node = make('button', '', name); node.type = 'button'; node.dataset.task = name; node.onclick = () => { if (tool) onTool(tool); showPane(name); }; rail.append(node); }
  function showPane(name) {
    for (const node of rail.children) { const on = node.dataset.task === name; node.classList.toggle('on', on); if (on) { node.setAttribute('aria-current', 'step'); node.scrollIntoView({block:'nearest', inline:'nearest'}); } else node.removeAttribute('aria-current'); }
    for (const pane of panes) pane.hidden = pane.dataset.pane !== name;
    const everything = name === 'All tools'; (everything ? $('all-tools') : options).append(dock); options.hidden = everything || name === 'Prompt'; $('work').scrollTop = 0;
  }
  $('import').onclick = onImport; for (const node of document.querySelectorAll('[data-demo]')) node.onclick = onDemo;
  showPane('Prompt');
  return {
    showPane,
    loadSounds(items, listen, add) { $('sound-list').replaceChildren(...(items || []).map(item => { const row = make('div', 'sound-row'), play = make('button', 'btn', 'Play'), put = make('button', 'btn', 'Add'); play.onclick = () => listen(item.id); put.onclick = () => add(item.id); row.append(make('span', '', item.name), play, put); return row; })); },
    loadDevices(actions) { $('device-grid').replaceChildren(...Object.entries(actions || {}).map(([id, action]) => { const node = make('button', 'btn'); node.append(make('strong', '', action.label), make('small', '', action.detail)); node.onclick = () => onDevice(id); return node; })); },
  };
}
