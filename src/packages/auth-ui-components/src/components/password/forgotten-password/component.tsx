import { useState } from 'react';
import { Field, Form, Formik, FormikHelpers } from 'formik';
import { useMutation } from '@apollo/client';
import { Alert } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { GraphweaverLogo } from '@exogee/graphweaver-admin-ui-components';

import styles from './styles.module.css';

import { SEND_FORGOTTEN_PASSWORD_LINK } from './graphql.js';

interface Form {
	username: string;
}

export const ForgottenPassword = () => {
	const [sendForgottenPasswordLink] = useMutation<{ result: boolean }>(
		SEND_FORGOTTEN_PASSWORD_LINK
	);
	const [error, setError] = useState<Error | undefined>();
	const [hasSent, setHasSent] = useState(false);

	const handleOnSubmit = async (values: Form, { resetForm }: FormikHelpers<Form>) => {
		setError(undefined);

		try {
			const { data } = await sendForgottenPasswordLink({
				variables: {
					username: values.username,
				},
			});

			if (data?.result === true) {
				setHasSent(true);
			} else {
				throw new Error('Failed to send forgotten password link');
			}
		} catch (error) {
			resetForm();
			setError(error instanceof Error ? error : new Error(String(error)));
		}
	};

	return hasSent ? (
		<div className={styles.wrapper}>
			<div className={styles.titleContainer}>Success! A password reset link has been sent.</div>
		</div>
	) : (
		<Formik<Form> initialValues={{ username: '' }} onSubmit={handleOnSubmit}>
			{({ isSubmitting }) => (
				<Form className={styles.wrapper}>
					<GraphweaverLogo width="52" className={styles.logo} />
					<div className={styles.titleContainer}>
						Please enter your username to get a forgotten password link.
					</div>
					<Field
						placeholder="Username"
						id="username"
						name="username"
						autofocus
						className={styles.textInputField}
					/>

					<div className={styles.buttonContainer}>
						<Button type="submit" disabled={isSubmitting} loading={isSubmitting}>
							Send Forgotten Password Link
						</Button>
					</div>
					{!!error && <Alert color="red">{error.message}</Alert>}
				</Form>
			)}
		</Formik>
	);
};
