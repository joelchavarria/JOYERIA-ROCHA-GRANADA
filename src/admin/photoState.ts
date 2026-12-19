export type PhotoState = { saved: string[]; paths: string[]; remoteConflict: string[] | null };
type Action =
  | { type: 'remote'; paths: string[] }
  | { type: 'acceptRemote'; paths: string[] }
  | { type: 'append'; path: string }
  | { type: 'remove'; path: string }
  | { type: 'move'; index: number; offset: number }
  | { type: 'discard' };
export const initialPhotoState: PhotoState = { saved: [], paths: [], remoteConflict: null };
const equal = (a: string[], b: string[]) => a.length === b.length && a.every((path, i) => path === b[i]);

/** Reconcile against the latest local state when the read actually completes. */
export function photoReducer(state: PhotoState, action: Action): PhotoState {
  switch (action.type) {
    case 'remote':
      if (equal(state.paths, state.saved) || equal(state.paths, action.paths)) return { saved: action.paths, paths: action.paths, remoteConflict: null };
      if (!equal(state.saved, action.paths)) return { ...state, remoteConflict: action.paths };
      return { ...state, remoteConflict: null };
    case 'acceptRemote': return { saved: action.paths, paths: action.paths, remoteConflict: null };
    case 'append': return { ...state, paths: [...state.paths, action.path] };
    case 'remove': return { ...state, paths: state.paths.filter(path => path !== action.path) };
    case 'discard': return { ...state, paths: state.saved };
    case 'move': {
      const target = action.index + action.offset;
      if (action.index < 0 || action.index >= state.paths.length || target < 0 || target >= state.paths.length) return state;
      const paths = [...state.paths]; [paths[action.index], paths[target]] = [paths[target], paths[action.index]];
      return { ...state, paths };
    }
  }
}
