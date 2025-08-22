use anchor_lang::prelude::*;
use anchor_lang::solana_program::program::invoke;
use anchor_lang::solana_program::system_instruction;

declare_id!("Fg6PaFpoGXkYsidMpWxTWq9MZ1tZrxG7iG8wG4wx2uA5");

#[program]
pub mod solmate {
    use super::*;

    pub fn start_session(ctx: Context<StartSession>, start_ts: i64) -> Result<()> {
        let session = &mut ctx.accounts.session;
        session.initiator = ctx.accounts.initiator.key();
        session.peer = ctx.accounts.peer_account.key();
        session.start_ts = start_ts;
        session.end_ts = 0;
        session.total_tips_lamports = 0;
        session.bump = ctx.bumps.session;
        Ok(())
    }

    pub fn end_session(ctx: Context<EndSession>, end_ts: i64) -> Result<()> {
        let session = &mut ctx.accounts.session;
        require!(session.end_ts == 0, SolmateError::SessionAlreadyEnded);
        let authed = ctx.accounts.authority.key() == session.initiator || ctx.accounts.authority.key() == session.peer;
        require!(authed, SolmateError::Unauthorized);
        session.end_ts = end_ts;
        Ok(())
    }

    pub fn tip_user(ctx: Context<TipUser>, amount: u64) -> Result<()> {
        require!(amount > 0, SolmateError::InvalidAmount);
        let fee = amount / 10;
        let to_recipient = amount.checked_sub(fee).ok_or(SolmateError::MathOverflow)?;

        let ix1 = system_instruction::transfer(&ctx.accounts.tipper.key(), &ctx.accounts.recipient.key(), to_recipient);
        invoke(&ix1, &[
            ctx.accounts.tipper.to_account_info(),
            ctx.accounts.recipient.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ])?;

        let ix2 = system_instruction::transfer(&ctx.accounts.tipper.key(), &ctx.accounts.treasury.key(), fee);
        invoke(&ix2, &[
            ctx.accounts.tipper.to_account_info(),
            ctx.accounts.treasury.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ])?;

        // Session aggregation left for later to avoid optional account complexity
        Ok(())
    }
}

#[derive(Accounts)]
pub struct StartSession<'info> {
    #[account(mut)]
    pub initiator: Signer<'info>,
    /// CHECK: peer is recorded only
    pub peer_account: UncheckedAccount<'info>,
    #[account(
        init,
        payer = initiator,
        space = 8 + Session::SIZE,
        seeds = [b"session", initiator.key().as_ref(), peer_account.key().as_ref()],
        bump
    )]
    pub session: Account<'info, Session>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct EndSession<'info> {
    pub authority: Signer<'info>,
    #[account(mut,
        seeds = [b"session", session.initiator.as_ref(), session.peer.as_ref()],
        bump = session.bump
    )]
    pub session: Account<'info, Session>,
}

#[derive(Accounts)]
pub struct TipUser<'info> {
    #[account(mut)]
    pub tipper: Signer<'info>,
    /// CHECK: recipient can be any system account
    #[account(mut)]
    pub recipient: UncheckedAccount<'info>,
    /// CHECK: treasury can be any system account (direct account MVP)
    #[account(mut)]
    pub treasury: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Session {
    pub initiator: Pubkey,
    pub peer: Pubkey,
    pub start_ts: i64,
    pub end_ts: i64,
    pub total_tips_lamports: u64,
    pub bump: u8,
}

impl Session {
    pub const SIZE: usize = 32 + 32 + 8 + 8 + 8 + 1;
}

#[error_code]
pub enum SolmateError {
    #[msg("Session already ended")] 
    SessionAlreadyEnded,
    #[msg("Unauthorized")] 
    Unauthorized,
    #[msg("Invalid amount")] 
    InvalidAmount,
    #[msg("Math overflow")] 
    MathOverflow,
}
