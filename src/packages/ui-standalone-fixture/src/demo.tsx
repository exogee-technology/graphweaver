import {
	Button,
	ComboBox,
	DatePicker,
	Link,
	Modal,
	notify,
	type ComboBoxOption,
	type DateRangeValue,
	type LoadOptions,
} from '@exogee/graphweaver-ui';
import { MultiSelect, Select, Stack, TextInput, Title } from '@mantine/core';
import { useState } from 'react';

const people: ComboBoxOption[] = Array.from({ length: 200 }, (_, index) => ({
	value: String(index + 1),
	label: `Person ${index + 1}`,
}));

const pageSize = 20;

// Stands in for a server: filters, pages, and takes a moment to respond.
const loadPeople: LoadOptions = ({ page, search, signal }) =>
	new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			const matches = people.filter((person) =>
				person.label.toLowerCase().includes(search.toLowerCase())
			);
			resolve(matches.slice((page - 1) * pageSize, page * pageSize));
		}, 150);
		signal.addEventListener('abort', () => {
			clearTimeout(timer);
			reject(new DOMException('Aborted', 'AbortError'));
		});
	});

export const Demo = ({ heading }: { heading: string }) => {
	const [modalOpen, setModalOpen] = useState(false);
	const [owner, setOwner] = useState<ComboBoxOption | null>(null);
	const [tags, setTags] = useState<ComboBoxOption[]>([]);
	const [date, setDate] = useState<string | null>(null);
	const [range, setRange] = useState<DateRangeValue>([null, null]);
	const [timeRange, setTimeRange] = useState<DateRangeValue>([null, null]);

	return (
		<Stack p="xl" maw={520}>
			<Title order={1}>{heading}</Title>

			<Button onClick={() => notify.success('Saved')}>Notify success</Button>
			<Button variant="default" onClick={() => notify.error('Something went wrong')}>
				Notify error
			</Button>
			<Button href="#linked">Button with href</Button>
			<Link href="#linked">Plain link</Link>

			<TextInput label="Name" placeholder="Type a name" />
			<Select label="Status" placeholder="Pick one" data={['Draft', 'Published', 'Archived']} />
			<MultiSelect label="Roles" placeholder="Pick roles" data={['Admin', 'Editor', 'Viewer']} />

			<ComboBox
				label="Owner (async, paged)"
				placeholder="Search people"
				loadOptions={loadPeople}
				value={owner}
				onChange={setOwner}
				clearable
				data-testid="owner-combobox"
			/>
			<ComboBox
				multiple
				label="Tags (static)"
				placeholder="Pick tags"
				options={people.slice(0, 10)}
				value={tags}
				onChange={setTags}
				data-testid="tags-combobox"
			/>

			<DatePicker
				label="Date"
				placeholder="Pick a date"
				value={date}
				onChange={setDate}
				clearable
			/>
			<DatePicker
				range
				label="Date range"
				placeholder="Pick dates"
				value={range}
				onChange={setRange}
			/>
			<DatePicker
				range
				withTime
				label="Date-time range"
				placeholder="Pick dates and times"
				value={timeRange}
				onChange={setTimeRange}
			/>

			<Button onClick={() => setModalOpen(true)}>Open modal</Button>
			<Modal
				opened={modalOpen}
				onClose={() => setModalOpen(false)}
				title="Delete entity"
				footer={
					<>
						<Button variant="default" onClick={() => setModalOpen(false)}>
							Cancel
						</Button>
						<Button color="red" onClick={() => setModalOpen(false)}>
							Delete
						</Button>
					</>
				}
			>
				Are you sure you want to delete this entity?
			</Modal>
		</Stack>
	);
};
