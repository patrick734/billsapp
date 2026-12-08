// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {BillsFeeVault} from "../src/BillsFeeVault.sol";
import {Bills} from "../src/Bills.sol";

contract Coin is ERC20 {
    constructor() ERC20("Coin", "COIN") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract Rejects {
    receive() external payable {
        revert("no");
    }
}

/// Tries to pay the same bill again while being paid.
contract Reenters {
    Bills bills;
    uint256 id;

    constructor(Bills b_) {
        bills = b_;
    }

    function setId(uint256 id_) external {
        id = id_;
    }

    receive() external payable {
        bills.pay{value: 1 ether}(id, 1 ether);
    }
}

contract BillsTest is Test {
    BillsFeeVault vault;
    Bills bl;
    Coin coin;
    address me = makeAddr("me");
    address payer = makeAddr("payer");
    address other = makeAddr("other");
    address team = makeAddr("team");

    function setUp() public {
        vault = new BillsFeeVault(address(this), makeAddr("treasury"));
        bl = new Bills(address(this), payable(address(vault)), 50);
        coin = new Coin();
        vm.deal(payer, 1000 ether);
        vm.deal(other, 1000 ether);
        coin.mint(payer, 1_000_000 ether);
    }

    function _make(address payee, address who, address token, uint128 amount, bool parts) internal returns (uint256) {
        vm.prank(me);
        return bl.create(payee, who, token, amount, uint40(block.timestamp + 7 days), parts, "Logo design");
    }

    function test_hypeBill() public {
        uint256 id = _make(me, payer, address(0), 10 ether, false);
        vm.prank(payer);
        bl.pay{value: 10 ether}(id, 10 ether);
        assertEq(me.balance, 9.95 ether);
        assertEq(address(vault).balance, 0.05 ether);
        assertEq(address(bl).balance, 0);

        Bills.BillView memory v = bl.getBill(id);
        assertEq(v.bill.paid, 10 ether);
        assertEq(v.bill.paidAt, block.timestamp);
        assertEq(v.payments, 1);
        Bills.Payment[] memory ps = bl.getPayments(id, 0, 10);
        assertEq(ps.length, 1);
        assertEq(ps[0].from, payer);
        assertEq(ps[0].amount, 10 ether);

        assertEq(bl.createdBy(me)[0], id);
        assertEq(bl.billedTo(payer)[0], id);
        assertEq(bl.paidBy(payer)[0], id);
        assertEq(bl.payTo(me).length, 0); // made by the payee itself

        vm.prank(payer);
        vm.expectRevert(Bills.NotOpen.selector);
        bl.pay{value: 1 ether}(id, 1 ether);
    }

    function test_tokenBillInPartsHasNoFee() public {
        uint256 id = _make(team, address(0), address(coin), 1000 ether, true);
        assertEq(bl.payTo(team)[0], id);

        vm.startPrank(payer);
        coin.approve(address(bl), type(uint256).max);
        bl.pay(id, 400 ether);
        vm.expectRevert(Bills.BadAmount.selector); // more than is left
        bl.pay(id, 601 ether);
        vm.expectRevert(Bills.BadAmount.selector); // HYPE sent with a token payment
        bl.pay{value: 1}(id, 100 ether);
        bl.pay(id, 600 ether);
        vm.stopPrank();

        assertEq(coin.balanceOf(team), 1000 ether);
        assertEq(coin.balanceOf(address(bl)), 0);
        assertEq(address(vault).balance, 0);
        Bills.BillView memory v = bl.getBill(id);
        assertEq(v.payments, 2);
        assertGt(v.bill.paidAt, 0);
        assertEq(bl.paidBy(payer).length, 1); // listed once however many payments
        assertEq(bl.getPayments(id, 1, 5).length, 1);
        assertEq(bl.getPayments(id, 5, 5).length, 0);
    }

    function test_wholeBillOnlyWithoutParts() public {
        uint256 id = _make(me, address(0), address(0), 2 ether, false);
        vm.prank(payer);
        vm.expectRevert(Bills.BadAmount.selector);
        bl.pay{value: 1 ether}(id, 1 ether);
        vm.prank(payer);
        vm.expectRevert(Bills.BadAmount.selector); // value doesn't match the amount
        bl.pay{value: 1 ether}(id, 2 ether);
        vm.prank(other); // anyone can pay a bill with no named payer
        bl.pay{value: 2 ether}(id, 2 ether);
        assertEq(me.balance, 1.99 ether);
    }

    function test_onlyTheNamedPayer() public {
        uint256 id = _make(me, payer, address(0), 1 ether, false);
        vm.prank(other);
        vm.expectRevert(Bills.NotPayer.selector);
        bl.pay{value: 1 ether}(id, 1 ether);
    }

    function test_cancel() public {
        uint256 id = _make(team, address(0), address(0), 3 ether, true);
        vm.prank(payer);
        bl.pay{value: 1 ether}(id, 1 ether);

        vm.prank(other);
        vm.expectRevert(Bills.NotYours.selector);
        bl.cancel(id);
        vm.prank(team); // the payee can cancel too
        bl.cancel(id);
        assertTrue(bl.getBill(id).bill.cancelled);
        assertEq(team.balance, 0.995 ether); // what was paid stays paid

        vm.prank(payer);
        vm.expectRevert(Bills.NotOpen.selector);
        bl.pay{value: 1 ether}(id, 1 ether);
        vm.prank(me);
        vm.expectRevert(Bills.NotOpen.selector);
        bl.cancel(id);

        uint256 done = _make(me, address(0), address(0), 1 ether, false);
        vm.prank(payer);
        bl.pay{value: 1 ether}(done, 1 ether);
        vm.prank(me);
        vm.expectRevert(Bills.NotOpen.selector); // a paid bill can't be cancelled
        bl.cancel(done);
    }

    function test_createRules() public {
        uint40 due = uint40(block.timestamp + 1 days);
        vm.startPrank(me);
        vm.expectRevert(Bills.BadPayee.selector);
        bl.create(address(0), address(0), address(0), 1, due, false, "x");
        vm.expectRevert(Bills.BadPayee.selector);
        bl.create(me, me, address(0), 1, due, false, "x");
        vm.expectRevert(Bills.BadPayee.selector);
        bl.create(address(coin), address(0), address(coin), 1, due, false, "x");
        vm.expectRevert(Bills.BadAmount.selector);
        bl.create(me, address(0), address(0), 0, due, false, "x");
        vm.expectRevert(Bills.BadAmount.selector); // not a token
        bl.create(me, address(0), makeAddr("nothing"), 1, due, false, "x");
        vm.expectRevert(Bills.BadDue.selector);
        bl.create(me, address(0), address(0), 1, uint40(block.timestamp), false, "x");
        vm.expectRevert(Bills.BadMemo.selector);
        bl.create(me, address(0), address(0), 1, due, false, "");
        vm.expectRevert(Bills.BadMemo.selector);
        bl.create(me, address(0), address(0), 1, due, false, string(new bytes(141)));
        bl.create(me, address(0), address(0), 1, 0, false, string(new bytes(140))); // no due date is fine
        vm.stopPrank();
        vm.expectRevert(Bills.BadBill.selector);
        bl.getBill(5);
    }

    function test_latePaymentStillWorks() public {
        uint256 id = _make(me, address(0), address(0), 1 ether, false);
        vm.warp(block.timestamp + 30 days);
        vm.prank(payer);
        bl.pay{value: 1 ether}(id, 1 ether);
        assertEq(me.balance, 0.995 ether);
    }

    function test_payeeThatRejectsHypeCantBePaid() public {
        Rejects r = new Rejects();
        uint256 id = _make(address(r), address(0), address(0), 1 ether, false);
        vm.prank(payer);
        vm.expectRevert(Bills.TransferFailed.selector);
        bl.pay{value: 1 ether}(id, 1 ether);
        assertEq(bl.getBill(id).bill.paid, 0);
    }

    function test_noReentry() public {
        Reenters r = new Reenters(bl);
        uint256 id = _make(address(r), address(0), address(0), 2 ether, true);
        r.setId(id);
        vm.prank(payer);
        vm.expectRevert(Bills.TransferFailed.selector); // its nested pay is refused, so its receive fails
        bl.pay{value: 1 ether}(id, 1 ether);
    }

    function test_feeIsFixedPerBill() public {
        uint256 old = _make(me, address(0), address(0), 1 ether, false);
        vm.expectRevert(Bills.InvalidConfig.selector);
        bl.setFee(201);
        bl.setFee(200);
        uint256 later = _make(me, address(0), address(0), 1 ether, false);
        vm.startPrank(payer);
        bl.pay{value: 1 ether}(old, 1 ether);
        bl.pay{value: 1 ether}(later, 1 ether);
        vm.stopPrank();
        assertEq(me.balance, 0.995 ether + 0.98 ether);
        vm.prank(me);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, me));
        bl.setFee(0);
    }

    /// Any amount, fee and way of paying in parts: the payee gets the bill less the fee, the vault the fee, nothing stays.
    function testFuzz_everythingAddsUp(uint128 amount, uint16 fee, uint8 parts, uint64 seed) public {
        amount = uint128(bound(amount, 1, 500 ether));
        fee = uint16(bound(fee, 0, 200));
        parts = uint8(bound(parts, 1, 8));
        bl.setFee(fee);
        uint256 id = _make(team, address(0), address(0), amount, true);
        uint256 expectFee;
        for (uint256 i; i < parts; ++i) {
            uint128 left = amount - bl.getBill(id).bill.paid;
            uint128 part = i == parts - 1 ? left : uint128(bound(uint256(keccak256(abi.encode(seed, i))), 1, left));
            vm.prank(payer);
            bl.pay{value: part}(id, part);
            expectFee += (uint256(part) * fee) / 10_000;
            if (part == left) break;
        }
        Bills.BillView memory v = bl.getBill(id);
        assertEq(v.bill.paid, amount);
        assertGt(v.bill.paidAt, 0);
        assertEq(address(vault).balance, expectFee);
        assertEq(team.balance + address(vault).balance, amount);
        assertEq(address(bl).balance, 0);
    }
}
