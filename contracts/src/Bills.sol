// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title Bills
 * @notice Payment requests. A bill asks for an amount of HYPE or of a token, to be paid to a wallet (its payee: the
 *         creator's own wallet, or another address such as a Splits address), for a reason written on the bill. It can
 *         name the one wallet allowed to pay it, have a due date, and allow paying in parts.
 *
 *         Payments go straight to the payee in the same transaction; this contract never holds anyone's money. Every
 *         payment is recorded on the bill, so the bill doubles as a receipt. The creator or the payee can cancel a bill
 *         that isn't fully paid; what was already paid stays paid.
 *
 *         The fee (`feeBps` when the bill was made, 0.5% at launch, at most 2%) is taken only from HYPE payments, out
 *         of what the payee receives, and goes to the fee vault. Token payments carry no fee. The contract owner can
 *         change only the fee for bills made afterwards.
 */
contract Bills is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 200;
    uint256 public constant MAX_MEMO = 140;
    address public constant HYPE = address(0);

    struct Bill {
        address creator;
        address payee; // who receives the payments
        address payer; // the only wallet that can pay it, or address(0) for anyone
        address token; // address(0) = HYPE
        uint128 amount; // asked for
        uint128 paid; // paid so far, before the fee
        uint40 createdAt;
        uint40 due; // 0 = no due date
        uint40 paidAt; // when it was paid in full, else 0
        uint16 feeBps; // fixed when the bill is made
        bool parts; // may be paid in several payments
        bool cancelled;
        string memo;
    }

    struct Payment {
        address from;
        uint128 amount; // before the fee
        uint40 at;
    }

    /// @notice A bill with how many payments it has had.
    struct BillView {
        uint256 id;
        Bill bill;
        uint256 payments;
    }

    address payable public immutable feeVault;
    uint16 public feeBps;

    Bill[] private _bills;
    mapping(uint256 id => Payment[]) private _payments;
    mapping(address creator => uint256[]) private _createdBy;
    mapping(address payee => uint256[]) private _payTo; // bills paid to a wallet it didn't create itself
    mapping(address payer => uint256[]) private _billedTo; // bills that name a payer
    mapping(address wallet => uint256[]) private _paidBy; // bills a wallet has paid toward
    mapping(address wallet => mapping(uint256 id => bool)) private _hasPaid;

    event BillCreated(
        uint256 indexed id,
        address indexed creator,
        address indexed payee,
        address payer,
        address token,
        uint256 amount,
        uint256 due,
        bool parts,
        uint16 feeBps,
        string memo
    );
    event Paid(uint256 indexed id, address indexed from, uint256 amount, uint256 fee, bool paidInFull);
    event Cancelled(uint256 indexed id, address by);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadBill();
    error BadAmount();
    error BadMemo();
    error BadDue();
    error BadPayee();
    error NotPayer();
    error NotOpen();
    error NotYours();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // -------------------------------------------------------------------- bills

    /// @notice Makes a bill. `payer` address(0) lets anyone pay it; `due` 0 means no due date; `parts` allows paying it
    ///         in several payments.
    function create(
        address payee,
        address payer,
        address token,
        uint128 amount,
        uint40 due,
        bool parts,
        string calldata memo
    ) external returns (uint256 id) {
        if (payee == address(0) || payee == token) revert BadPayee();
        if (payer == payee) revert BadPayee();
        if (amount == 0) revert BadAmount();
        if (token != HYPE && token.code.length == 0) revert BadAmount();
        if (due != 0 && due <= block.timestamp) revert BadDue();
        uint256 n = bytes(memo).length;
        if (n == 0 || n > MAX_MEMO) revert BadMemo();

        id = _bills.length;
        Bill storage b = _bills.push();
        b.creator = msg.sender;
        b.payee = payee;
        b.payer = payer;
        b.token = token;
        b.amount = amount;
        b.createdAt = uint40(block.timestamp);
        b.due = due;
        b.feeBps = feeBps;
        b.parts = parts;
        b.memo = memo;

        _createdBy[msg.sender].push(id);
        if (payee != msg.sender) _payTo[payee].push(id);
        if (payer != address(0)) _billedTo[payer].push(id);
        emit BillCreated(id, msg.sender, payee, payer, token, amount, due, parts, feeBps, memo);
    }

    /// @notice Pays `amount` toward a bill. For HYPE, send exactly `amount` with the call; for a token, approve this
    ///         contract for `amount` first. Without parts, `amount` must be the whole bill.
    function pay(uint256 id, uint128 amount) external payable nonReentrant {
        Bill storage b = _bill(id);
        if (b.cancelled || b.paidAt != 0) revert NotOpen();
        if (b.payer != address(0) && msg.sender != b.payer) revert NotPayer();
        uint128 left = b.amount - b.paid;
        if (amount == 0 || amount > left || (!b.parts && amount != left)) revert BadAmount();

        b.paid += amount;
        bool full = b.paid == b.amount;
        if (full) b.paidAt = uint40(block.timestamp);
        _payments[id].push(Payment(msg.sender, amount, uint40(block.timestamp)));
        if (!_hasPaid[msg.sender][id]) {
            _hasPaid[msg.sender][id] = true;
            _paidBy[msg.sender].push(id);
        }

        uint256 fee;
        if (b.token == HYPE) {
            if (msg.value != amount) revert BadAmount();
            fee = (uint256(amount) * b.feeBps) / BPS;
            (bool ok,) = b.payee.call{value: amount - fee}("");
            if (!ok) revert TransferFailed();
            if (fee != 0) {
                (ok,) = feeVault.call{value: fee}("");
                if (!ok) revert TransferFailed();
            }
        } else {
            if (msg.value != 0) revert BadAmount();
            IERC20(b.token).safeTransferFrom(msg.sender, b.payee, amount);
        }
        emit Paid(id, msg.sender, amount, fee, full);
    }

    /// @notice The creator or the payee closes a bill that isn't fully paid. Payments already made stay with the payee.
    function cancel(uint256 id) external {
        Bill storage b = _bill(id);
        if (msg.sender != b.creator && msg.sender != b.payee) revert NotYours();
        if (b.cancelled || b.paidAt != 0) revert NotOpen();
        b.cancelled = true;
        emit Cancelled(id, msg.sender);
    }

    // -------------------------------------------------------------------- reads

    function billCount() external view returns (uint256) {
        return _bills.length;
    }

    function getBill(uint256 id) public view returns (BillView memory v) {
        v.id = id;
        v.bill = _bill(id);
        v.payments = _payments[id].length;
    }

    function getBills(uint256[] calldata ids) external view returns (BillView[] memory out) {
        out = new BillView[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = getBill(ids[i]);
        }
    }

    /// @notice Up to `count` payments of a bill, starting at `start`.
    function getPayments(uint256 id, uint256 start, uint256 count) external view returns (Payment[] memory out) {
        _bill(id);
        Payment[] storage ps = _payments[id];
        uint256 end = start + count > ps.length ? ps.length : start + count;
        out = new Payment[](end > start ? end - start : 0);
        for (uint256 i = start; i < end; ++i) {
            out[i - start] = ps[i];
        }
    }

    /// @notice Bills a wallet made.
    function createdBy(address creator) external view returns (uint256[] memory) {
        return _createdBy[creator];
    }

    /// @notice Bills paid to a wallet that someone else made (for example to a Splits address).
    function payTo(address payee) external view returns (uint256[] memory) {
        return _payTo[payee];
    }

    /// @notice Bills that name `payer` as the one wallet that can pay them.
    function billedTo(address payer) external view returns (uint256[] memory) {
        return _billedTo[payer];
    }

    /// @notice Bills a wallet has paid toward.
    function paidBy(address wallet) external view returns (uint256[] memory) {
        return _paidBy[wallet];
    }

    // -------------------------------------------------------------------- owner

    /// @notice Changes the fee for bills made from now on. Bills already made keep theirs.
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // ----------------------------------------------------------------- internal

    function _bill(uint256 id) private view returns (Bill storage) {
        if (id >= _bills.length) revert BadBill();
        return _bills[id];
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }
}
