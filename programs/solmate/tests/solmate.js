const anchor = require('@coral-xyz/anchor');
const assert = require('chai').assert;

describe('solmate', () => {
  // Configure the client to use the local cluster.
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Solmate;

  it('can build the IDL and loads the program', async () => {
    assert.ok(program.programId);
  });
});
