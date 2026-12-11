// One-click style templates. A template sets subtitle style, layout, layers, clip looks,
// transitions and master loudness on the current project; every part stays editable afterwards.
import {createLayer, defaultLayout} from './layers.js';
import {presetStyle} from './kinetic.js';

const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2);
const projectLength = project => Math.max(0, ...[...(project.clips || []), ...(project.titles || [])].map(item => item.start + item.length));

function outro(end, handle = '@YOURHANDLE', length = 3.5) {
  return createLayer('outro', Math.max(0, end - length), {length, handle, template:true, anchor:'end'});
}
function forClips(project, edit) { (project.clips || []).forEach((clip, index) => edit(clip, index)); }

export const builtInTemplates = [
  {id:'showcase', name:'Before / after showcase', description:'Raw clip on a tilted black-and-white card, the edit in front, CTA below, blur-in captions, tracking box and an outro.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'before-after', rawLabel:'NO EDIT', editLabel:'FINAL', ctaSmall:'Your clips can look like this too', cta:'DM me to start', watermark:''};
      project.captionKit = {...presetStyle('blur-serif'), preset:'blur-serif', y:.42};
      project.master = 'hot';
      forClips(project, (clip, i) => { if (i) clip.transition = {type:i % 2 ? 'rack-focus' : 'none', duration:.3}; });
      return [
        createLayer('hud', 0, {style:'box-handles', color:'#ffffff', readout:false, length:Math.min(1.2, end), template:true}),
        createLayer('shape', Math.min(1.1, end * .1), {shape:'bang', fill:'#ff8a1f', w:.08, h:.1, x:.3, y:.3, length:1, template:true}),
        outro(end),
      ];
    }},
  {id:'raw-vs-edit', name:'Raw vs edited', description:'Side-by-side cards on a dark warm background, warm film grade with grain, curved italic captions and an outro.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'split', rawLabel:'RAW', editLabel:'EDITED', editTabColor:'#f5c518', background:'#4a2e1e', background2:'#0d0907', textColor:'#f3ead9', title:'HOW I EDIT', subtitle:'MY VIDEOS'};
      project.captionKit = {...presetStyle('curved-italic'), preset:'curved-italic', y:.72};
      project.master = 'punchy';
      forClips(project, clip => { clip.looks = [{id:'film', amount:.6}]; });
      return [
        createLayer('fx', 0, {fx:'grain', amount:.45, length:Math.max(.1, end), enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        createLayer('hud', Math.min(1.5, end * .2), {style:'brackets', color:'#f5c518', readout:true, length:1.2, template:true}),
        outro(end),
      ];
    }},
  {id:'explainer', name:'Effect list explainer', description:'Talking head with a stepping list, a phone picture-in-picture, bold captions with yellow keywords, a social card and an outro.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'none'};
      project.captionKit = {...presetStyle('bold-pop'), preset:'bold-pop', y:.8};
      project.master = 'punchy';
      const listEnd = Math.max(1, end * .55);
      return [
        createLayer('text', 0, {text:'10 EFFECTS YOU CAN MAKE', style:{...presetStyle('bold-pop'), size:.06}, y:.08, length:listEnd, template:true}),
        createLayer('list', 0, {y:.2, length:listEnd, step:Math.max(.4, listEnd / 10), template:true}),
        createLayer('video', .3, {frame:'phone', w:.42, h:.5, y:.56, length:Math.max(.5, listEnd - .3), template:true}),
        createLayer('card', Math.max(0, end - 7), {length:3, y:.6, template:true}),
        outro(end),
      ];
    }},
  {id:'kinetic-poster', name:'Kinetic poster', description:'Red and teal graphic look with condensed caps, glitch and whip cuts, RGB split, light leaks and a black-frame outro.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'none'};
      project.captionKit = {...presetStyle('condensed-red'), preset:'condensed-red', size:.12, y:.5};
      project.master = 'hot';
      forClips(project, (clip, i) => {
        clip.looks = [{id:'cool', amount:.5}, {id:'rgb-split', amount:.25}];
        if (i) clip.transition = {type:['glitch', 'whip-left', 'flash', 'whip-right'][i % 4], duration:.3};
      });
      return [
        createLayer('fx', 0, {fx:'light-leak', amount:.35, length:Math.min(2, end), template:true}),
        createLayer('shape', Math.min(1, end * .1), {shape:'burst', fill:'#ffd84a', w:.45, z:'behind', y:.38, length:1.4, template:true}),
        createLayer('fx', 0, {fx:'vignette', amount:.5, length:Math.max(.1, end), enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        outro(end),
      ];
    }},
  {id:'red-studio', name:'Red studio interview', description:'Dark high-contrast interview with giant condensed type behind the speaker, white bar wipe intro, film grade and an outro.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'none'};
      project.captionKit = {...presetStyle('condensed-red'), preset:'condensed-red', size:.13, y:.3};
      project.master = 'punchy';
      forClips(project, (clip, i) => {
        clip.person = true; clip.personText = 'back';
        clip.looks = [{id:'poster', amount:.3}, {id:'film', amount:.35}];
        if (i) clip.transition = {type:i === 1 ? 'bar-wipe' : 'flash', duration:.35};
      });
      return [
        createLayer('fx', 0, {fx:'vignette', amount:.65, length:Math.max(.1, end), enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        createLayer('fx', 0, {fx:'flash', color:'#ffffff', amount:.9, length:.25, enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        outro(end),
      ];
    }},
  {id:'pop-poster', name:'Pop poster', description:'Cut-out speaker on a flat colour with halftone dots, a spinning burst behind, bold outline captions, doodles and a glow sweep.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'none'};
      project.captionKit = {...presetStyle('outline'), preset:'outline', size:.1, y:.74};
      project.master = 'punchy';
      forClips(project, (clip, i) => {
        clip.person = true; clip.personText = 'front'; clip.personBackdrop = 'color'; clip.personBackdropColor = '#ffd84a';
        if (i) clip.transition = {type:i % 2 ? 'whip-left' : 'flash', duration:.25};
      });
      return [
        createLayer('fx', 0, {fx:'halftone', color:'#ff4f8b', amount:.6, z:'behind', length:Math.max(.1, end), enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        createLayer('shape', 0, {shape:'burst', fill:'#ffffff', w:.7, z:'behind', y:.42, length:Math.max(.1, end), template:true}),
        createLayer('shape', Math.min(.8, end * .1), {shape:'scribble-circle', stroke:'#ff2d3d', w:.42, h:.2, y:.74, length:1.6, template:true}),
        createLayer('shape', Math.min(2, end * .3), {shape:'doodle-arrow', stroke:'#111111', w:.22, h:.1, x:.24, y:.3, rotation:20, length:1.5, template:true}),
        createLayer('shape', Math.min(1.4, end * .2), {shape:'sparkle', fill:'#ffffff', w:.08, x:.8, y:.22, length:2, template:true}),
        createLayer('fx', Math.min(.4, end * .05), {fx:'glow-sweep', amount:.7, length:1.2, enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        outro(end),
      ];
    }},
  {id:'clean-podcast', name:'Clean podcast', description:'Neutral grade, karaoke-pill captions, letterbox and a tracker that follows the speaker.',
    apply(project, end) {
      project.layout = {...defaultLayout, type:'none'};
      project.captionKit = {...presetStyle('karaoke-pill'), preset:'karaoke-pill', y:.8};
      project.master = 'natural';
      forClips(project, clip => { clip.headMode = clip.headMode && clip.headMode !== 'off' ? clip.headMode : 'captions'; });
      return [
        createLayer('fx', 0, {fx:'letterbox', amount:.5, length:Math.max(.1, end), enter:{preset:'none'}, exit:{preset:'none'}, template:true}),
        outro(end),
      ];
    }},
];

// Applies a template in place. Earlier template layers are replaced; the user's own layers stay.
export function applyTemplate(project, template) {
  const end = Math.max(1, projectLength(project));
  const layers = (project.layers || []).filter(layer => !layer.template);
  const added = template.apply ? template.apply(project, end) : applySaved(project, template, end);
  project.layers = [...layers, ...added];
  project.style = template.id;
  return added.length;
}

// User templates: a snapshot of the look, without media or caption text.
export function captureTemplate(project, name) {
  const end = Math.max(1, projectLength(project));
  return {
    id:'user-' + uid(), name:String(name || 'My template').slice(0, 60), user:true,
    captionKit:project.captionKit ? structuredClone(project.captionKit) : null,
    layout:project.layout ? structuredClone(project.layout) : null,
    master:project.master || 'natural',
    clipLook:(project.clips || []).find(clip => clip.looks?.length)?.looks ?? null,
    transition:(project.clips || []).find(clip => clip.transition?.type && clip.transition.type !== 'none')?.transition ?? null,
    layers:(project.layers || []).map(layer => {
      const copy = structuredClone(layer);
      if (layer.start + layer.length >= end - .05) { copy.anchor = 'end'; copy.fromEnd = end - layer.start; }
      else copy.at = layer.start / end;
      delete copy.asset; delete copy.avatar; delete copy.logo;
      return copy;
    }),
  };
}

function applySaved(project, template, end) {
  if (template.captionKit) project.captionKit = structuredClone(template.captionKit); else delete project.captionKit;
  project.layout = template.layout ? structuredClone(template.layout) : {...defaultLayout};
  project.master = template.master;
  forClips(project, (clip, index) => {
    if (template.clipLook) clip.looks = structuredClone(template.clipLook);
    if (template.transition && index) clip.transition = {...template.transition};
  });
  return (template.layers || []).map(layer => {
    const copy = {...structuredClone(layer), id:uid(), template:true};
    copy.start = layer.anchor === 'end' ? Math.max(0, end - (layer.fromEnd ?? layer.length)) : Math.max(0, (layer.at ?? 0) * end);
    delete copy.at; delete copy.fromEnd;
    return copy;
  });
}
