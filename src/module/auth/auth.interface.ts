export interface IUser {
  name: string;
  email: string;
  password: string;
  role?: "attendee" | "organizer";
}

export type PartialUser = Partial<IUser>;
