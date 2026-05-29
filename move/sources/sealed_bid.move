module sealed_bid::auction {
    use sui::object::{Self, UID, ID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::clock::{Self, Clock};
    use sui::balance::{Self, Balance};
    use sui::event;
    use std::option::{Self, Option};
    use std::vector;
    use std::string::{Self, String};
    use sui::hash;
    use sui::bcs;

    // =========================================================
    // Errors
    // =========================================================
    const ENotCommitPhase: u64      = 0;
    const ENotRevealPhase: u64      = 1;
    const EAlreadyRevealed: u64     = 2;
    const EInvalidReveal: u64       = 3;
    const EAuctionNotEnded: u64     = 4;
    const EAlreadySettled: u64      = 5;
    const ENotCreator: u64          = 6;
    const EZeroPrize: u64           = 7;
    const ERevealPhasePassed: u64   = 8;
    const EMismatchedAuction: u64   = 9;
    const EInvalidPaymentAmount: u64 = 10;

    // =========================================================
    // Events
    // =========================================================
    public struct AuctionCreated has copy, drop {
        auction_id: ID,
        creator: address,
        title: String,
        prize_amount: u64,
        commit_end_ms: u64,
        reveal_end_ms: u64,
    }

    public struct BidCommitted has copy, drop {
        auction_id: ID,
        bidder: address,
        commitment_id: ID,
        blob_id: String,
    }

    public struct BidRevealed has copy, drop {
        auction_id: ID,
        bidder: address,
        amount: u64,
    }

    public struct AuctionSettled has copy, drop {
        auction_id: ID,
        winner: Option<address>,
        winning_bid: u64,
        prize_amount: u64,
    }

    // =========================================================
    // Core Objects
    // =========================================================

    public struct Auction has key {
        id: UID,
        creator: address,
        title: String,
        description: String,
        prize: Balance<SUI>,
        commit_end_ms: u64,
        reveal_end_ms: u64,
        settled: bool,
        winner: Option<address>,
        winning_bid: u64,
        highest_bid_balance: Balance<SUI>,
        total_commitments: u64,
        total_reveals: u64,
    }

    public struct Commitment has key, store {
        id: UID,
        auction_id: ID,
        bidder: address,
        hash: vector<u8>,
        blob_id: String,
        revealed: bool,
        revealed_amount: u64,
    }

    public struct AuctionAdminCap has key, store {
        id: UID,
        auction_id: ID,
    }

    // =========================================================
    // Public Entry Functions
    // =========================================================

    public entry fun create_auction(
        title: vector<u8>,
        description: vector<u8>,
        prize: Coin<SUI>,
        commit_duration_ms: u64,
        reveal_duration_ms: u64,
        clock: &Clock,
        ctx: &mut TxContext
    ) {
        let prize_amount = coin::value(&prize);
        assert!(prize_amount > 0, EZeroPrize);

        let now = clock::timestamp_ms(clock);
        let commit_end = now + commit_duration_ms;
        let reveal_end = commit_end + reveal_duration_ms;
        let creator = tx_context::sender(ctx);

        let auction = Auction {
            id: object::new(ctx),
            creator,
            title: string::utf8(title),
            description: string::utf8(description),
            prize: coin::into_balance(prize),
            commit_end_ms: commit_end,
            reveal_end_ms: reveal_end,
            settled: false,
            winner: option::none(),
            winning_bid: 0,
            highest_bid_balance: balance::zero(),
            total_commitments: 0,
            total_reveals: 0,
        };

        let admin_cap = AuctionAdminCap {
            id: object::new(ctx),
            auction_id: object::id(&auction),
        };

        event::emit(AuctionCreated {
            auction_id: object::id(&auction),
            creator,
            title: auction.title,
            prize_amount,
            commit_end_ms: commit_end,
            reveal_end_ms: reveal_end,
        });

        transfer::share_object(auction);
        transfer::transfer(admin_cap, creator);
    }

    public entry fun commit_bid(
        auction: &mut Auction,
        hash: vector<u8>,
        blob_id: vector<u8>,
        clock: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock);
        assert!(now < auction.commit_end_ms, ENotCommitPhase);

        let bidder = tx_context::sender(ctx);

        let commitment = Commitment {
            id: object::new(ctx),
            auction_id: object::id(auction),
            bidder,
            hash,
            blob_id: string::utf8(blob_id),
            revealed: false,
            revealed_amount: 0,
        };

        auction.total_commitments = auction.total_commitments + 1;

        event::emit(BidCommitted {
            auction_id: object::id(auction),
            bidder,
            commitment_id: object::id(&commitment),
            blob_id: commitment.blob_id,
        });

        transfer::transfer(commitment, bidder);
    }

    public entry fun reveal_bid(
        auction: &mut Auction,
        commitment: &mut Commitment,
        bid_amount: u64,
        salt: vector<u8>,
        payment: Coin<SUI>,
        clock: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock);
        assert!(now >= auction.commit_end_ms, ENotRevealPhase);
        assert!(now < auction.reveal_end_ms, ERevealPhasePassed);
        assert!(!commitment.revealed, EAlreadyRevealed);
        assert!(commitment.auction_id == object::id(auction), EMismatchedAuction);
        assert!(coin::value(&payment) == bid_amount, EInvalidPaymentAmount);

        // Reconstruct the preimage: le_bytes(bid_amount) || salt
        let bid_bytes = bcs::to_bytes(&bid_amount);
        let mut preimage = bid_bytes;
        vector::append(&mut preimage, salt);

        // Verify against stored hash
        let computed_hash = hash::keccak256(&preimage);
        assert!(computed_hash == commitment.hash, EInvalidReveal);

        commitment.revealed = true;
        commitment.revealed_amount = bid_amount;
        auction.total_reveals = auction.total_reveals + 1;

        // Update winner tracking & handle SUI refunds
        if (bid_amount > auction.winning_bid) {
            // Refund the previous leader immediately
            if (option::is_some(&auction.winner)) {
                let prev_winner = *option::borrow(&auction.winner);
                let prev_bid = balance::withdraw_all(&mut auction.highest_bid_balance);
                let refund_coin = coin::from_balance(prev_bid, ctx);
                transfer::public_transfer(refund_coin, prev_winner);
            };

            // Hold current highest bid payment
            let payment_balance = coin::into_balance(payment);
            balance::join(&mut auction.highest_bid_balance, payment_balance);

            auction.winning_bid = bid_amount;
            auction.winner = option::some(commitment.bidder);
        } else {
            // Immediately refund this caller because they did not beat the current leader
            transfer::public_transfer(payment, commitment.bidder);
        };

        event::emit(BidRevealed {
            auction_id: object::id(auction),
            bidder: commitment.bidder,
            amount: bid_amount,
        });
    }

    public entry fun settle(
        auction: &mut Auction,
        clock: &Clock,
        ctx: &mut TxContext
    ) {
        let now = clock::timestamp_ms(clock);
        assert!(now >= auction.reveal_end_ms, EAuctionNotEnded);
        assert!(!auction.settled, EAlreadySettled);

        auction.settled = true;

        let prize_balance = balance::withdraw_all(&mut auction.prize);
        let prize_coin = coin::from_balance(prize_balance, ctx);
        let prize_amount = coin::value(&prize_coin);

        let winner = auction.winner;
        let winning_bid = auction.winning_bid;

        if (option::is_some(&winner)) {
            let winner_addr = *option::borrow(&winner);
            // 1. Send creator's prize to the winner
            transfer::public_transfer(prize_coin, winner_addr);

            // 2. Send winner's bid payment to the creator
            let winning_bid_balance = balance::withdraw_all(&mut auction.highest_bid_balance);
            let winning_bid_coin = coin::from_balance(winning_bid_balance, ctx);
            transfer::public_transfer(winning_bid_coin, auction.creator);
        } else {
            // No valid reveals — return prize to creator
            transfer::public_transfer(prize_coin, auction.creator);
            
            // Clean up any remaining balance (should be 0)
            let remaining_bid_balance = balance::withdraw_all(&mut auction.highest_bid_balance);
            let remaining_bid_coin = coin::from_balance(remaining_bid_balance, ctx);
            transfer::public_transfer(remaining_bid_coin, auction.creator);
        };

        event::emit(AuctionSettled {
            auction_id: object::id(auction),
            winner,
            winning_bid,
            prize_amount,
        });
    }

    public entry fun reclaim_prize(
        auction: &mut Auction,
        cap: &AuctionAdminCap,
        clock: &Clock,
        ctx: &mut TxContext
    ) {
        assert!(cap.auction_id == object::id(auction), ENotCreator);
        let now = clock::timestamp_ms(clock);
        assert!(now >= auction.reveal_end_ms, EAuctionNotEnded);
        assert!(!auction.settled, EAlreadySettled);
        assert!(option::is_none(&auction.winner), EAlreadySettled);

        auction.settled = true;

        let prize_balance = balance::withdraw_all(&mut auction.prize);
        let prize_coin = coin::from_balance(prize_balance, ctx);
        transfer::public_transfer(prize_coin, auction.creator);
    }

    // =========================================================
    // View Functions
    // =========================================================

    public fun get_phase(auction: &Auction, clock: &Clock): u8 {
        let now = clock::timestamp_ms(clock);
        if (now < auction.commit_end_ms) { 0 }
        else if (now < auction.reveal_end_ms) { 1 }
        else { 2 }
    }

    public fun prize_amount(auction: &Auction): u64 {
        balance::value(&auction.prize)
    }

    public fun is_settled(auction: &Auction): bool {
        auction.settled
    }

    public fun winner(auction: &Auction): Option<address> {
        auction.winner
    }

    public fun winning_bid(auction: &Auction): u64 {
        auction.winning_bid
    }
}
