import { WalletService } from './walletService';

const address = '111127RX5ZgiAdRaQy4AWy57RdvAAckdELReEBxzvWYVvdnR32PiHA';
const originalFetch = global.fetch;

afterEach(() => {
    global.fetch = originalFetch;
});

it.each(['ExprInt', 'ExprBigInt'])('reads the native wallet %s balance and retains history', async (kind) => {
    const transactions = [{ deploy_id: 'signed-deploy', block_number: 12 }];
    const fetchMock = jest.fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ expr: [{ [kind]: { data: '1000000000201' } }] }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { deployments: transactions } }) });
    global.fetch = fetchMock;

    const result = await WalletService.getWalletBalance(address);

    expect(result.balance.dust).toBe(1000000000201);
    expect(result.transactions).toEqual(transactions);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/explore-deploy$/);
    expect(JSON.parse(request.body).term).toContain('rho:rev:wallet');
    expect(JSON.parse(request.body).term).toContain(`wallet!("balance", "${address}", *balanceCh)`);
});

it('propagates native wallet errors instead of displaying a successful balance', async () => {
    global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ expr: [{ ExprString: { data: 'balance unavailable' } }] }),
    });
    await expect(WalletService.getWalletBalance(address)).rejects.toThrow('balance unavailable');
});
