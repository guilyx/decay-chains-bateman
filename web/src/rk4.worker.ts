// Runs long RK4 integrations off the main thread, so the page stays responsive.
import { simulate } from './bateman';

export interface Rk4Request {
  id: number;
  lambdas: number[];
  n0: number;
  times: number[];
}
export interface Rk4Response {
  id: number;
  rows: number[][];
  ms: number;
}

self.onmessage = (e: MessageEvent<Rk4Request>) => {
  const { id, lambdas, n0, times } = e.data;
  const start = performance.now();
  const rows = simulate(lambdas, n0, times, 'rk4');
  const reply: Rk4Response = { id, rows, ms: performance.now() - start };
  self.postMessage(reply);
};
