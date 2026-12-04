import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeasuredCalls, ServerModel, useLiveAi } from './LiveAiFacts';

const meta = { engine: 'foundry:Phi-4-mini-instruct', aiEnabled: true, dataSent: '', callsPerAction: 1, knownLimits: [] };
const stats = { actions: 3, aiCalls: 2, callsPerAction: 0.67, bySource: { ai: 2, fallback: 1, refused: 0 }, feedback: { up: 4, down: 1 } };

function Facts() {
  const live = useLiveAi(0);
  return (
    <>
      <ServerModel {...live} />
      <MeasuredCalls {...live} />
    </>
  );
}

describe('live AI facts on the copilot page', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the model and the calls the server measured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/ai/meta') ? meta : stats), { status: 200 })),
    );
    render(<Facts />);
    expect(await screen.findByText('Phi-4-mini-instruct (Microsoft Foundry, Azure)')).toBeInTheDocument();
    expect(screen.getByText('0,67')).toBeInTheDocument();
    expect(screen.getByLabelText('4 avis positifs')).toBeInTheDocument();
  });

  it('says the server is down instead of guessing a model', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    render(<Facts />);
    expect(await screen.findByText(/Serveur injoignable/)).toBeInTheDocument();
    expect(screen.queryByText(/Mesuré par le serveur/)).not.toBeInTheDocument();
  });
});
