export interface CSAPIAnnouncement {
  /**
   * HTML text of the announcement
   */
  body: string;
  title: string;
  /**
   * Date format: dd.mm.yyyy
   */
  date: string;
  id: string;
  visible: boolean;
  important: boolean;
  relevant: boolean;
}
