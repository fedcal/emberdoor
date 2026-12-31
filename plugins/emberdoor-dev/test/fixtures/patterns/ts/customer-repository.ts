export class CustomerRepository {
  constructor(private readonly db: Database) {}
  async byId(id: string): Promise<Customer> {
    return this.db.query('select * from customers where id = $1', [id]);
  }
  async rename(id: string, name: string): Promise<void> {
    await this.db.query('update customers set name = $2 where id = $1', [id, name]);
  }
}
