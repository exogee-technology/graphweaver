import { Ref } from '@mikro-orm/core';
import { Entity, ManyToOne, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Invoice } from './invoice';
import { Track } from './track';

@Entity({ tableName: 'InvoiceLine' })
export class InvoiceLine {
	@PrimaryKey({ fieldName: 'InvoiceLineId', type: 'number' })
	invoiceLineId!: number;

	@ManyToOne({
		entity: () => Invoice,
		ref: true,
		fieldName: 'InvoiceId',
		index: 'IFK_InvoiceLineInvoiceId',
	})
	invoice!: Ref<Invoice>;

	@ManyToOne({
		entity: () => Track,
		ref: true,
		fieldName: 'TrackId',
		index: 'IFK_InvoiceLineTrackId',
	})
	track!: Ref<Track>;

	@Property({ fieldName: 'UnitPrice', type: 'NUMERIC(10,2)' })
	// Mikro-orm serializes this as a string for precision, but it's a number in the database
	unitPrice!: string;

	@Property({ fieldName: 'Quantity', type: 'number' })
	quantity!: number;
}
