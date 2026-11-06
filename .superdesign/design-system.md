# GIỮ LÔ design system — flow.md revision

Keep the existing Agricultural SaaS identity: dark tea #173D32, interactive #2F654C, cream #F8F7F2, white cards, border #E2E8E2, Be Vietnam Pro with Arial fallback. Sidebar 248px; desktop content32px; card14px/button10px/input8px radius. Data and operational actions take priority.

KPI cards show label, number and supporting text with no icons. Status badges and counts use transparent backgrounds, no border, larger text, 2px vertical padding and readable wrapping; header counts stretch with their section title. BLOCKED uses CircleAlert with text. QC labels are Đạt / Không đạt / Cần kiểm tra.

Tea leaf palettes: Oolong #8A6A37 on #F8EED9; Shan Tuyet #698278 on #F0F3F0; black #8E4635 on #F9E9E2; green #3D8451 on #E8F4E8. Preserve category labels alongside color.

The five workflow steps are static content. The card ends with a full-width Bắt đầu kiểm soát action and right-aligned alert icon. Confirmation selects a single active lot, explains rechecking when relevant, and requires explicit Hủy/Xác nhận. Native app records via API, never pretends to approve quality.

Canvas is a labelled illustrative design reference; actual data and API behavior live in the application. Use mobile wrapping, horizontal data-table scrolling, accessible labels/focus and touch targets.

Latest button correction: center the Bắt đầu kiểm soát label independently across the full button width, with ArrowRight pinned to the right. This supersedes the earlier alert-icon instruction for this button only; blocked status keeps CircleAlert.
