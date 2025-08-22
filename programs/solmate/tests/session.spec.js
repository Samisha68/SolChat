const anchor = require('@coral-xyz/anchor');
const { SystemProgram, PublicKey, Keypair, LAMPORTS_PER_SOL } = anchor.web3;
const { assert } = require('chai');

describe('solmate sessions', () => {
  const provider = anchor.AnchorProvider.local();
  anchor.setProvider(provider);
  const program = anchor.workspace.Solmate;

  it('start and end a session', async () => {
    const initiator = provider.wallet.payer;
    const peer = Keypair.generate();

    // derive PDA for session
    const [sessionPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('session'), initiator.publicKey.toBuffer(), peer.publicKey.toBuffer()],
      program.programId
    );

    const tx1 = await program.methods
      .startSession(new anchor.BN(Date.now()))
      .accounts({
        initiator: initiator.publicKey,
        peerAccount: peer.publicKey,
        session: sessionPda,
        systemProgram: SystemProgram.programId,
      })
      .signers([])
      .rpc();

    const session = await program.account.session.fetch(sessionPda);
    assert.equal(session.initiator.toBase58(), initiator.publicKey.toBase58());
    assert.equal(session.peer.toBase58(), peer.publicKey.toBase58());
    assert.equal(session.endTs.toNumber(), 0);

    const tx2 = await program.methods
      .endSession(new anchor.BN(Date.now()))
      .accounts({
        authority: initiator.publicKey,
        session: sessionPda,
      })
      .rpc();

    const session2 = await program.account.session.fetch(sessionPda);
    assert.isAbove(session2.endTs.toNumber(), 0);
  });

  it('tip splits 90/10', async () => {
    const tipper = provider.wallet.payer;
    const recipient = Keypair.generate();
    const treasury = Keypair.generate();

    // airdrop to tipper to ensure balance
    await provider.connection.requestAirdrop(tipper.publicKey, 2 * LAMPORTS_PER_SOL);
    await provider.connection.confirmTransaction(await provider.connection.getLatestBlockhash());

    const preRecipient = await provider.connection.getBalance(recipient.publicKey);
    const preTreasury = await provider.connection.getBalance(treasury.publicKey);

    const amount = 1_000_000; // 0.001 SOL

    await program.methods
      .tipUser(new anchor.BN(amount))
      .accounts({
        tipper: tipper.publicKey,
        recipient: recipient.publicKey,
        treasury: treasury.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const postRecipient = await provider.connection.getBalance(recipient.publicKey);
    const postTreasury = await provider.connection.getBalance(treasury.publicKey);

    assert.equal(postRecipient - preRecipient, Math.floor(amount * 0.9));
    assert.equal(postTreasury - preTreasury, Math.floor(amount * 0.1));
  });
});
