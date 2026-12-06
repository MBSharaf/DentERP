# Plan: Lab user control, Milling blocks, Doctor portal, New plans, Lab approval

Status: approved by owner on 2026-12-06. Order: phases 1 to 5 as listed.

Decisions:
- 6-month plan: base price raised to 12,000 so 25% off gives exactly 9,000.
- 3-month plan: base 6,250, final 4,700 (shown as 25% off, rounded).
- Doctor portal login: mobile number + password set by the lab, changed by the doctor on first login.

## What exists today

- Lab roles are fixed in `AppRoles` (LabOwner, LabManager, Supervisor, Receptionist, Technician, Accountant, Courier). Permissions are hard-coded role lists in `PermissionPolicies`.
- Staff CRUD exists at `api/v1/lab/staff`, allowed for LabOwner and LabManager.
- Inventory has generic `InventoryItem` rows. Nothing is specific to milling blocks, and nothing links a block to a case.
- Doctors are records only. They have no login.
- Plans live in `SubscriptionPlanCatalog`. Before this work they were Monthly 2,000, 6-month 10,000, Annual 20,000, plus a Trial (replaced in Phase 4).
- A new lab is active and in trial the moment it registers. There is no approval step.

## Phase 1: Lab user control and permissions

- New roles:
  - `DataEntry`: case intake and editing only, no finance.
  - `Milling`: block stock and case-to-block linking.
- New permission catalogue. Each permission is a string, for example `cases.create`, `cases.edit`, `finance.view`, `inventory.manage`, `blocks.manage`, `blocks.link`, `doctors.manage`, `users.manage`.
- Each role starts from a default permission set. The Lab Owner can add or remove permissions per user. The overrides are stored in a `UserPermission` table.
- The JWT carries `perm` claims, and policies check permissions instead of role lists. Existing role checks keep working because every role maps to its default set.
- Only the Lab Owner can create, edit, disable or re-enable a user, reset their password, and change their permissions. The Lab Manager loses `users.manage` by default.
- Web: a "Users & Permissions" page with a user list, an add/edit form, a role picker and permission toggles.

## Phase 2: Milling, block stock and case linking

- New `MillingBlock` entity (tenant scoped):

  | Field | Notes |
  |---|---|
  | `BlockName` | Brand or product name |
  | `Translucency` | Enum: HT White, ST White, STC, Multilayer, 3D Pro, 4D Pro |
  | `ScaleFactor` | `decimal(18,5)` |
  | `VitaShade` | Enum A1 to D4, plus BL1 to BL4 |
  | `SupplierId` | Optional, so a block can be traced to its company |
  | `LotNumber` | Optional |
  | `CreatedAtUtc` | Set automatically |
  | `Code` | Generated automatically, unique |
  | `Status` | InStock, InUse, Finished |

- Code format: `{YYMMDD}-{SHADE}-{NAME3}-{SEQ}`, for example `261206-A2-KAT-0042`.
  - `SEQ` comes from the existing `TenantSequenceGenerator`, so it never repeats inside a lab.
  - A unique index on `(TenantId, Code)` guarantees uniqueness even under a race.
- New `CaseBlockUsage` link: case, block, which units/teeth, who, when, and optional notes. One case can use several blocks, and one block serves many cases.
- Traceability views:
  - Case page shows "milled from block X (supplier, lot, shade, date)".
  - Block page lists every case milled from it. This answers the question "a crown broke, which block was it?"
- Web: a "Milling" page with a block stock list, an add-block form, and a "link case to block" action. It follows the owner's reference image.

## Phase 3: Doctor portal and design approval

- The lab creates a portal login for a doctor from the Doctors page. Login is mobile number + password. The lab sets the first password, and the doctor must change it on first login.
- New role `Doctor`. A doctor user is bound to one `DoctorId`, and every query is filtered to that doctor's cases inside the lab tenant.
- New `CaseDesign` entity:

  | Field | Notes |
  |---|---|
  | `CaseId` | |
  | `Version` | |
  | `StorageKey` | The HTML file. Only `.html` is accepted. Size limit and content type are checked. |
  | `UploadedBy` | Lab or Doctor |
  | `Status` | PendingReview, Approved, Rejected |
  | `RejectionReason` | Required when rejected, validated in Domain |
  | `ReviewedAtUtc` | |

- Flow:
  1. The lab uploads a design.
  2. The doctor sees it, downloads it, and approves or rejects it with a reason.
  3. The lab sees the result immediately through its notifications and the case badge.
  4. The doctor can also upload an HTML file for the lab.
- Security: the HTML is served only as a download (`Content-Disposition: attachment`), with a strict CSP when viewed and a sandboxed iframe, so a design file cannot run scripts in the app's origin.

## Phase 4: New subscription plans

The plans are changed in `SubscriptionPlanCatalog`. Each plan gets base price, discount, final price and free months. Paid duration equals paid months plus free months.

| Plan | Base | Discount | Final | Free months | Total access |
|---|---|---|---|---|---|
| 3 months | 6,250 | 25% (rounded) | 4,700 | 1 | 4 months |
| 6 months | 12,000 | 25% | 9,000 | 2 | 8 months |
| 12 months | 25,000 | 25% | 18,750 | 3 | 15 months |

Existing subscriptions keep their end dates. The new plans apply to the next payment.

## Phase 5: Lab approval before trial

- New `ApprovalStatus` on `Laboratory`: PendingApproval, Approved, Rejected. It also gets `ApprovedAt`, `ApprovedBy`, `ReviewNotes` and `RejectionReason`.
- Registration creates the lab as PendingApproval. The owner can log in but sees only a "Waiting for approval" screen. Every other endpoint returns 403 `lab_pending_approval`.
- The platform dashboard gets a "New lab requests" queue with the lab's contact details, and Approve or Reject with notes.
- The trial clock starts at approval, not at registration.
- Existing labs are migrated as Approved.

## Delivery

Each phase is TDD. Each one updates the DTOs, regenerates the client and adds tests, and is committed separately.
