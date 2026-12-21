import { ID, Entity, Field } from '@exogee/graphweaver';

/** A user as the Cognito provider reads it: an AWS SDK user record with `id` set to its Username. */
export type CognitoUserRecord = {
	id: string;
	Username?: string;
	Enabled?: boolean;
	UserStatus?: string;
	Attributes?: { Name?: string; Value?: string }[];
	Groups?: string[];
};

/**
 * The value of each `CognitoUser` field for a user record. The GraphQL entity and the provider's
 * filter both read fields through this, so a filter matches exactly what a query would return.
 */
export const cognitoUserFields = (user: CognitoUserRecord) => ({
	id: user.id,
	username: user.Username,
	enabled: user.Enabled,
	email: user.Attributes?.find((attribute) => attribute.Name === 'email')?.Value ?? null,
	userStatus: user.UserStatus ?? null,
	groups: user.Groups?.join(',') ?? '',
	attributes: user.Attributes === undefined ? null : JSON.stringify(user.Attributes),
});

@Entity('CognitoUser')
export class CognitoUser {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	username!: string;

	@Field(() => Boolean)
	enabled!: boolean;

	@Field(() => String, { nullable: true })
	email?: string | null;

	@Field(() => String, { nullable: true })
	userStatus?: string | null;

	@Field(() => String, { nullable: true })
	groups?: string | null;

	@Field(() => String, { nullable: true })
	attributes?: string | null;

	static fromBackendEntity(user: CognitoUserRecord | null | undefined) {
		// Graphweaver passes null through when no user was found.
		if (!user) return null;
		return Object.assign(new CognitoUser(), cognitoUserFields(user));
	}
}
