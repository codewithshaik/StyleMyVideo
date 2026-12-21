// The live link between the open studio and Claude. In memory, on this computer only:
// the studio posts what it shows, Claude's tools read it and queue changes, the studio applies them.
const limit = 50;
const state = {summary:null, seen:0, claude:0, commands:[], messages:[], next:1, results:new Map(), owner:''};
export const studioLink = {
  /** The studio reports its state and picks up queued commands newer than `after`. */
  sync({summary, after = 0, results = [], messages = [], client = '', focused = false} = {}) {
    // Two studio tabs may be open. Claude talks to one: the tab with a video, and of two such tabs the one in use.
    if (client !== state.owner) {
      const video = Boolean(summary && !summary.empty), had = Boolean(state.summary && !state.summary.empty);
      if (studioLink.open() && !(video && (!had || focused))) return {commands:[], claude:state.claude};
      state.owner = client; state.commands = [];
    }
    if (summary) state.summary = summary;
    state.seen = Date.now();
    for (const result of results) state.results.set(result.id, result);
    for (const text of messages) state.messages.push({at:new Date().toISOString(), ...text});
    state.messages = state.messages.slice(-limit); state.commands = state.commands.filter(item => item.id > after).slice(-limit);
    while (state.results.size > limit) state.results.delete(state.results.keys().next().value);
    return {commands:state.commands, claude:state.claude};
  },
  touch() { state.claude = Date.now(); },
  open: () => Date.now() - state.seen < 9000,
  read({clear = false} = {}) { const messages = state.messages; if (clear) state.messages = []; return {open:studioLink.open(), summary:state.summary, messages}; },
  /** Queue a command and wait for the studio to apply it. */
  async send(command, wait = 5000) {
    if (!studioLink.open()) throw new Error('The studio is not open. Call open_studio, open the link in a browser on this computer, then try again.');
    const id = state.next++; state.commands.push({...command, id});
    for (const until = Date.now() + wait; Date.now() < until;) { await new Promise(resolve => setTimeout(resolve, 120)); if (state.results.has(id)) { const result = state.results.get(id); state.results.delete(id); return result; } }
    return {id, ok:false, message:'The studio has not answered yet. It may be rendering.'};
  },
};
