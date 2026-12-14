import { Meta, StoryObj } from '@storybook/react-vite';
import { CodeViewer } from './component';

const meta = {
	title: 'Display/CodeViewer',
	component: CodeViewer,
	parameters: {
		docs: {
			description: {
				component:
					'A syntax-highlighted, read-only code block for GraphQL, JSON or TypeScript, with line numbers and a copy button. Useful on custom pages.',
			},
		},
	},
	argTypes: {
		code: { control: 'text', description: 'The code to display' },
		language: {
			control: 'select',
			options: ['graphql', 'json', 'typescript'],
			description: 'The language to highlight the code as',
		},
		fill: {
			control: 'boolean',
			description: "Stretch to fill the parent's height, scrolling the code inside it",
		},
	},
} as Meta<typeof CodeViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TypeScript: Story = {
	args: {
		language: 'typescript',
		code: `@Entity('Submission', {
	provider: new MikroBackendProvider(OrmSubmission, pgConnection),
})
export class Submission {
	@Field(() => ID)
	id!: string;

	// Uploaded straight to S3 with a signed URL
	@MediaField({ storageProvider: s3 })
	image?: Media;
}`,
	},
};

export const GraphQL: Story = {
	args: {
		language: 'graphql',
		code: `query CrossDatasourceFiltering {
  tasks(filter: { user: { username_in: ["mike_jones", "jane_smith"] } }) {
    description
    user {
      username
    }
  }
}`,
	},
};

export const Json: Story = {
	args: {
		language: 'json',
		code: JSON.stringify({ limit: 10, filter: { roles: ['ADMIN'], active: true } }, null, 2),
	},
};
