import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  selector: 'app-join',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <form [formGroup]="form" action="/join" method="post">
        <p><input formControlName="email" type="email" placeholder="Email address"></p>
        @if (true) {
          <p><label for="city">City</label><input id="city" formControlName="city"></p>
        }
        <button type="submit" class="primary">Submit</button>
      </form>
    </main>`,
  styles: `
    .primary { background: #14532d; color: #fff; }
    .primary:focus { outline: none; }`,
})
export class JoinComponent {
  readonly form = new FormGroup({ email: new FormControl('', { nonNullable: true, validators: [Validators.required] }), city: new FormControl('', { nonNullable: true }) });
}
