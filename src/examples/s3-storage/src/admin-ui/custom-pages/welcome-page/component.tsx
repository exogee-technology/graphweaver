import { Space } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import {
	Arrow,
	CodeViewer,
	WelcomePage as WelcomePageLayout,
} from '@exogee/graphweaver-admin-ui-components';

import styles from './styles.module.css';

export const WelcomePage = () => (
	<WelcomePageLayout skipPath="/Submission">
		<Space h={30} />
		<h2 className={styles.heading}>S3 Storage Example</h2>
		<Space h={30} />
		<p>This example shows how to store media in AWS S3 with Graphweaver.</p>
		<Space h={20} />
		<p>
			Graphweaver supports adding media fields to your entities. This allows you to store images,
			videos, etc. The media in these fields is uploaded to S3 via a signed URL, and the resulting
			location is passed to the backend in a mutation.
		</p>
		<Space h={10} />
		<p> The underlying storage in the database is in PostgreSQL in a JSON field:</p>
		<CodeViewer
			language="typescript"
			code={`import { BigIntType } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

@Entity()
export class Submission {
	@PrimaryKey({ type: new BigIntType('string') })
	id!: string;

	@Property({ type: 'json', nullable: true })
	image?: { filename: string; type: string };
}`}
		/>
		<p>
			We need a storage provider which tells the backend what credentials we want to use, what
			bucket to put the files in, etc:
		</p>
		<Space h={10} />
		<CodeViewer
			language="typescript"
			code={`const s3 = new S3StorageProvider({
	bucketName: process.env.AWS_S3_BUCKET,
	region: process.env.AWS_REGION,
	type: StorageType.S3,
	expiresIn: 3600,
	endpoint: process.env.AWS_S3_ENDPOINT,
});`}
		/>
		<p>Then we can configure our media field:</p>
		<CodeViewer
			language="typescript"
			code={`@Entity('Submission', {
	provider: new MikroBackendProvider(OrmSubmission, pgConnection),
})
export class Submission {
	@Field(() => ID)
	id!: string;

	@MediaField({ storageProvider: s3 })
	image?: Media;
}`}
		/>
		<p>
			This creates a query that will generate a signed URL, and a mutation to accept the result once
			S3 has accepted the file upload from the client. Ready to have a look?
		</p>
		<Space h={10} />
		<p>
			If you're stuck,{' '}
			<a
				href="https://join.slack.com/t/graphweaver/shared_invite/zt-2hxeb04d3-reNTqeVUAWy2YVXWscWRaw"
				target="_blank"
				rel="noopener noreferrer"
			>
				reach out to us on Slack.
			</a>{' '}
			We're here to help!
		</p>
		<Space h={30} />
		<Button
			className={styles.button}
			href="/Submission"
			justify="space-between"
			rightSection={<Arrow className={styles.arrow} />}
		>
			Get started!
		</Button>
	</WelcomePageLayout>
);
