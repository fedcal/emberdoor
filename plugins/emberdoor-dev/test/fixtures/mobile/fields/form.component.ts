@Component({
  selector: 'app-form',
  template: `
    <input formControlName="email" type="text">
    <input formControlName="replyEmail" type="email" [attr.autocomplete]="'email'">
  `,
})
export class FormComponent {}
