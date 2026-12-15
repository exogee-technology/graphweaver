import { createRequire } from 'node:module';
import type { Plugin } from 'vite';
import {
	loadCustomPages,
	loadCustomFields,
	loadAuth,
	loadCsvExportOverrides,
	loadTrustedDocuments,
} from './loaders/index.js';

const require = createRequire(import.meta.url);

const resolved = (virtualModuleId: string) => `\0${virtualModuleId}`;

export interface ViteGraphweaverOptions {
	projectRoot?: string;
}

const graphweaverPlugin = ({
	projectRoot = process.cwd(),
}: ViteGraphweaverOptions = {}): Plugin => {
	const virtualModuleId = 'virtual:graphweaver-user-supplied-custom-pages';
	const resolvedVirtualModuleId = resolved(virtualModuleId);

	const virtualCustomFieldsModuleId = 'virtual:graphweaver-user-supplied-custom-fields';
	const resolvedVirtualCustomFieldModuleId = resolved(virtualCustomFieldsModuleId);

	const virtualAuthRoutesId = 'virtual:graphweaver-auth-ui-components';
	const resolvedVirtualAuthRoutesModuleId = resolved(virtualAuthRoutesId);

	const virtualAdminUiCsvExportOverrides = 'virtual:graphweaver-admin-ui-csv-export-overrides';
	const resolvedVirtualAdminUiCsvExportOverrides = resolved(virtualAdminUiCsvExportOverrides);

	const virtualTrustedDocuments = 'virtual:graphweaver-trusted-documents';
	const resolvedVirtualTrustedDocuments = resolved(virtualTrustedDocuments);

	let adminUiPath: string | undefined;

	return {
		name: 'vite-plugin-graphweaver',
		configResolved(config) {
			adminUiPath = config.root;
		},
		resolveId(id) {
			if (!adminUiPath) throw new Error('Config must be resolved to resolve specific files.');

			// This function allows the node module to exist in either the user's
			// node_modules directory, or in the admin-ui package's node_modules directory.
			if (id === virtualModuleId) return resolvedVirtualModuleId;
			if (id === virtualCustomFieldsModuleId) return resolvedVirtualCustomFieldModuleId;
			if (id === virtualAuthRoutesId) return resolvedVirtualAuthRoutesModuleId;
			if (id === virtualAdminUiCsvExportOverrides) return resolvedVirtualAdminUiCsvExportOverrides;
			if (id === virtualTrustedDocuments) return resolvedVirtualTrustedDocuments;

			// Ok, if it's not any of our virtual modules, it may be in the user's project
			// directory.
			try {
				// Try to find it in the user's project folder or Admin UI, either is fine.
				const userNodeModule = require.resolve(id, { paths: [adminUiPath, projectRoot] });
				if (userNodeModule) return userNodeModule;
			} catch (error: any) {
				// Module not found errors are expected, so we don't need to log them.
				if (error.code !== 'MODULE_NOT_FOUND') {
					console.error('Error while resolving module: ', error);
				}
			}

			// Ok, it's either one of ours or it's not found in general. Let the
			// default Vite behaviour happen for it.
		},
		async load(id) {
			if (!projectRoot) throw new Error('Config must be resolved to resolve specific files.');

			if (id === resolvedVirtualModuleId) return await loadCustomPages(projectRoot);
			if (id === resolvedVirtualCustomFieldModuleId) return await loadCustomFields(projectRoot);
			if (id === resolvedVirtualAuthRoutesModuleId) return await loadAuth();
			if (id === resolvedVirtualAdminUiCsvExportOverrides)
				return await loadCsvExportOverrides(projectRoot);
			if (id === resolvedVirtualTrustedDocuments) return await loadTrustedDocuments(projectRoot);
		},
	};
};

export default graphweaverPlugin;
