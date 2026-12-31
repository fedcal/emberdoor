class Stock:
    def __init__(self):
        self.watchers = []

    def watch(self, callback):
        self.watchers.append(callback)

    def take(self, amount):
        for tell in self.watchers:
            tell(amount)
