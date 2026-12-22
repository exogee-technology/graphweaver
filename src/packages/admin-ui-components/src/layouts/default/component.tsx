import { Drawer, Splitter } from '@mantine/core';
import type { UseSplitterReturnValue } from '@mantine/hooks';
import { useRef, useState } from 'react';

import { SideBar } from '../../side-bar/index.js';
import { RequireSchema } from '../../require-schema/index.js';
import styles from './styles.module.css';
import { MenuIcon } from '../../assets/menu.js';

const SIDEBAR_MIN_WIDTH = '220px';
const SIDEBAR_MAX_WIDTH = '820px';
const SIDEBAR_START_WIDTH = '320px';
const CONTENT_SIZE = 100;

export const DefaultLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
	const [openMenu, setOpenMenu] = useState(false);
	const splitter = useRef<UseSplitterReturnValue>(null);

	// Splitter's own double-click reset restores the ratio of the default sizes, which for a
	// fixed-width sidebar beside a flexible content pane isn't the starting width, so reset it here.
	const resetSidebarWidth = () => splitter.current?.setSizes([SIDEBAR_START_WIDTH, CONTENT_SIZE]);

	const handleOpenMenu = () => setOpenMenu(true);
	const handleCloseMenu = () => setOpenMenu(false);

	return (
		<RequireSchema>
			<div className={styles.wrapper}>
				<div className={styles.titleBar} onClick={handleOpenMenu}>
					<MenuIcon />
				</div>
				<Splitter
					lineSize={6}
					className={styles.container}
					classNames={{ handle: styles.resizer }}
					splitterRef={splitter}
					resetOnDoubleClick={false}
					getHandleProps={() => ({ onDoubleClick: resetSidebarWidth })}
				>
					<Splitter.Pane
						className={styles.sidebar}
						defaultSize={SIDEBAR_START_WIDTH}
						min={SIDEBAR_MIN_WIDTH}
						max={SIDEBAR_MAX_WIDTH}
					>
						<SideBar />
					</Splitter.Pane>
					<Splitter.Pane className={styles.content} defaultSize={CONTENT_SIZE}>
						{children}
					</Splitter.Pane>
				</Splitter>
			</div>
			<Drawer opened={openMenu} onClose={handleCloseMenu} size={320} withCloseButton={false}>
				<SideBar />
			</Drawer>
		</RequireSchema>
	);
};
