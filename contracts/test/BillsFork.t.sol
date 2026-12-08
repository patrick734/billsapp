// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BillsFeeVault} from "../src/BillsFeeVault.sol";
import {Bills} from "../src/Bills.sol";

/// A HYPE bill and a $ROOM bill paid in parts on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract BillsFork -vv
contract BillsForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_bills() public {
        BillsFeeVault vault = new BillsFeeVault(address(this), makeAddr("treasury"));
        Bills bl = new Bills(address(this), payable(address(vault)), 50);
        address studio = makeAddr("studio");
        address client = makeAddr("client");
        vm.deal(client, 20 ether);
        deal(ROOM, client, 1_000_000 ether);

        vm.startPrank(studio);
        uint256 h = bl.create(studio, client, address(0), 12 ether, uint40(block.timestamp + 14 days), false, "Site");
        uint256 r = bl.create(studio, client, ROOM, 1_000_000 ether, 0, true, "Retainer");
        vm.stopPrank();

        vm.startPrank(client);
        bl.pay{value: 12 ether}(h, 12 ether);
        IERC20(ROOM).approve(address(bl), 1_000_000 ether);
        bl.pay(r, 250_000 ether);
        bl.pay(r, 750_000 ether);
        vm.stopPrank();

        assertEq(studio.balance, 11.94 ether);
        assertEq(address(vault).balance, 0.06 ether);
        assertEq(IERC20(ROOM).balanceOf(studio), 1_000_000 ether);
        assertEq(address(bl).balance, 0);
        assertEq(IERC20(ROOM).balanceOf(address(bl)), 0);
        assertGt(bl.getBill(r).bill.paidAt, 0);
        console2.log("12 HYPE bill: 11.94 to the payee, 0.06 to the vault; 1M ROOM bill paid in two parts, no fee");
    }
}
