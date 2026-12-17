# Architecture

> Status: draft. Will be completed once the tech stack is chosen (see ADRs).

## Context

ResortManagement helps resort staff manage rooms, guests, bookings, services
and billing, and lets guests view and manage their reservations.

## Users

- **Guest**: searches availability, books, views and cancels bookings.
- **Receptionist**: checks guests in and out, manages bookings and room status.
- **Housekeeping**: updates room cleaning and maintenance status.
- **Manager / Admin**: manages rooms, rates, services, staff accounts and reports.

## Domain modules

| Module   | Responsibility                                               |
|----------|--------------------------------------------------------------|
| Rooms    | Room types, rates, capacity, status                          |
| Guests   | Guest profiles and contact details                           |
| Bookings | Reservations, availability, check-in and check-out           |
| Services | Extra services (dining, spa, activities) and their bookings  |
| Billing  | Invoices and payments for stays and services                 |
| Auth     | Staff and guest accounts, roles and permissions              |

## Key business rules

- A room cannot have two bookings with overlapping dates.
- Check-in is only possible on or after the booking start date, for a confirmed booking.
- A room must be marked clean before it can be assigned to a new guest.
- The invoice for a stay includes the room charges plus all services used.

## High-level design

_To be added: components, data model and deployment once the stack is decided._
