import { Field, ID, Entity } from '@exogee/graphweaver';
import { ApplyAccessControlList } from '../../decorators/index.js';

export interface CredentialStorage {
	id: string;
	username: string;
	password?: string;
}

@ApplyAccessControlList({
	Everyone: {
		// everyone can read their own credentials by default
		read: (context) => ({ id: context.user?.id }),
		create: true,
	},
})
@Entity('Credential', {
	adminUIOptions: { readonly: false },
	apiOptions: { excludeFromBuiltInWriteOperations: true },
})
export class Credential {
	@Field(() => ID)
	id!: string;

	@Field(() => String, { adminUIOptions: { summaryField: true } })
	username!: string;
}
