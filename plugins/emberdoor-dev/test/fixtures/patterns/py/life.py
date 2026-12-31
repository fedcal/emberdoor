NEXT_STATES = {
    "draft": {"paid", "cancelled"},
    "paid": {"shipped", "cancelled"},
    "shipped": set(),
    "cancelled": set(),
}
SIZES = {"small": ["s", "xs"], "large": ["l", "xl"]}
