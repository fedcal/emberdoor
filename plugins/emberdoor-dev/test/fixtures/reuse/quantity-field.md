# Quantity field

| Line | What to write |
|---|---|
| Purpose | Lets a person choose how many of one thing they want. |
| Required inputs | `value` (whole number): how many are chosen now; `label` (text): what is being counted |
| Optional inputs | `max` (whole number): the most that can be chosen, no limit when absent; `size` (compact, normal): how much room it takes, default normal |
| Events | `change` (whole number): the person chose another amount |
| Content it accepts | A short hint under the field, given by the caller |
| States | Disabled when the caller says so; error with the message of the caller; empty is not possible, it starts at the value given |
| Accessibility | Role spinbutton, named by the label; arrow keys change it by one; the focus stays in the field |
| What it refuses | It never saves the amount: the caller does. For a price use the price field |
