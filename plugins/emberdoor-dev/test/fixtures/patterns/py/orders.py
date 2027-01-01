class Orders:
    """Every query about orders."""

    def __init__(self, db):
        self.db = db

    def open_ones(self):
        return self.db.execute("SELECT id, state FROM orders WHERE state <> 'closed'")

    def save(self, order):
        self.db.execute("UPDATE orders SET state = ? WHERE id = ?", (order.state, order.id))
