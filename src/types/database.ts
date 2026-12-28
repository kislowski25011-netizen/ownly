
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"engine": string,"id": number,"records": NonNullable<Json>,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"engine"?: string,"id"?: never,"records"?: NonNullable<Json>,"role": string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"engine"?: string,"id"?: never,"records"?: NonNullable<Json>,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_user_id_fkey"
      columns: ["conversation_id","user_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"ai_usage": {
                  Row: {
                    "created_at": string,"feature": string,"id": number,"input_tokens": number,"model": string,"output_tokens": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feature": string,"id"?: never,"input_tokens"?: number,"model": string,"output_tokens"?: number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"feature"?: string,"id"?: never,"input_tokens"?: number,"model"?: string,"output_tokens"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: never,"user_id": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"budgets": {
                  Row: {
                    "amount_minor": number,"created_at": string,"currency": string,"ends_on": string | null,"id": string,"label": string | null,"starts_on": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"currency": string,"ends_on"?: string | null,"id"?: string,"label"?: string | null,"starts_on"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"currency"?: string,"ends_on"?: string | null,"id"?: string,"label"?: string | null,"starts_on"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dismissed_notices": {
                  Row: {
                    "dismissed_at": string,"notice_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dismissed_at"?: string,"notice_key": string,"user_id"?: string
                  }
                  Update: {
                    "dismissed_at"?: string,"notice_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"documents": {
                  Row: {
                    "created_at": string,"extracted": Json | null,"extraction_status": string,"id": string,"is_sample": boolean,"issued_on": string | null,"kind": string,"mime_type": string,"order_id": string | null,"order_item_id": string | null,"size_bytes": number,"storage_path": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"extracted"?: Json | null,"extraction_status"?: string,"id"?: string,"is_sample"?: boolean,"issued_on"?: string | null,"kind"?: string,"mime_type": string,"order_id"?: string | null,"order_item_id"?: string | null,"size_bytes": number,"storage_path": string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"extracted"?: Json | null,"extraction_status"?: string,"id"?: string,"is_sample"?: boolean,"issued_on"?: string | null,"kind"?: string,"mime_type"?: string,"order_id"?: string | null,"order_item_id"?: string | null,"size_bytes"?: number,"storage_path"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "documents_order_item_id_order_id_fkey"
      columns: ["order_item_id","order_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id","order_id"]
    }
                  ]
                },"mail_addresses": {
                  Row: {
                    "code": string,"created_at": string,"last_mail_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"last_mail_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"last_mail_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"mail_finds": {
                  Row: {
                    "created_at": string,"details": NonNullable<Json>,"file": string | null,"file_bytes": number | null,"fingerprint": string,"id": string,"kind": string,"sender": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details": NonNullable<Json>,"file"?: string | null,"file_bytes"?: never,"fingerprint": string,"id"?: string,"kind": string,"sender"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"file"?: string | null,"file_bytes"?: never,"fingerprint"?: string,"id"?: string,"kind"?: string,"sender"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "category_id": string | null,"id": string,"name": string,"order_id": string,"photo_link": string | null,"photo_path": string | null,"position": number,"price_known": boolean,"quantity": number,"unit_price_minor": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"id"?: string,"name": string,"order_id": string,"photo_link"?: string | null,"photo_path"?: string | null,"position"?: number,"price_known"?: boolean,"quantity"?: number,"unit_price_minor"?: number,"user_id"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"id"?: string,"name"?: string,"order_id"?: string,"photo_link"?: string | null,"photo_path"?: string | null,"position"?: number,"price_known"?: boolean,"quantity"?: number,"unit_price_minor"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "spending_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "bought_from_business": boolean | null,"created_at": string,"currency": string,"delivered_on": string | null,"discount_minor": number,"id": string,"is_sample": boolean,"kept_on": string | null,"notes": string | null,"order_number": string | null,"ordered_on": string,"ordered_on_known": boolean,"request_id": string | null,"retailer_id": string,"return_deadline": string | null,"shipping_minor": number,"source": string,"status": string,"total_minor": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bought_from_business"?: boolean | null,"created_at"?: string,"currency": string,"delivered_on"?: string | null,"discount_minor"?: number,"id"?: string,"is_sample"?: boolean,"kept_on"?: string | null,"notes"?: string | null,"order_number"?: string | null,"ordered_on": string,"ordered_on_known"?: boolean,"request_id"?: string | null,"retailer_id": string,"return_deadline"?: string | null,"shipping_minor"?: number,"source"?: string,"status"?: string,"total_minor": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "bought_from_business"?: boolean | null,"created_at"?: string,"currency"?: string,"delivered_on"?: string | null,"discount_minor"?: number,"id"?: string,"is_sample"?: boolean,"kept_on"?: string | null,"notes"?: string | null,"order_number"?: string | null,"ordered_on"?: string,"ordered_on_known"?: boolean,"request_id"?: string | null,"retailer_id"?: string,"return_deadline"?: string | null,"shipping_minor"?: number,"source"?: string,"status"?: string,"total_minor"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_retailer_id_fkey"
      columns: ["retailer_id"]
isOneToOne: false
      referencedRelation: "retailers"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "country": string,"created_at": string,"currency": string,"display_name": string | null,"id": string,"locale": string,"onboarded_at": string | null,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country"?: string,"created_at"?: string,"currency"?: string,"display_name"?: string | null,"id": string,"locale"?: string,"onboarded_at"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "country"?: string,"created_at"?: string,"currency"?: string,"display_name"?: string | null,"id"?: string,"locale"?: string,"onboarded_at"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"refunds": {
                  Row: {
                    "created_at": string,"currency": string,"expected_minor": number,"id": string,"note": string | null,"order_id": string,"received_minor": number,"received_on": string | null,"request_id": string | null,"return_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": string,"expected_minor": number,"id"?: string,"note"?: string | null,"order_id": string,"received_minor"?: number,"received_on"?: string | null,"request_id"?: string | null,"return_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"expected_minor"?: number,"id"?: string,"note"?: string | null,"order_id"?: string,"received_minor"?: number,"received_on"?: string | null,"request_id"?: string | null,"return_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "refunds_return_id_user_id_fkey"
      columns: ["return_id","user_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"retailer_special_periods": {
                  Row: {
                    "checked_on": string,"counted_on": string,"days": number | null,"from_on": string,"id": string,"policy_url": string,"retailer_id": string,"to_on": string,"until_on": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_on": string,"counted_on": string,"days"?: number | null,"from_on": string,"id"?: string,"policy_url": string,"retailer_id": string,"to_on": string,"until_on"?: string | null
                  }
                  Update: {
                    "checked_on"?: string,"counted_on"?: string,"days"?: number | null,"from_on"?: string,"id"?: string,"policy_url"?: string,"retailer_id"?: string,"to_on"?: string,"until_on"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "retailer_special_periods_retailer_id_fkey"
      columns: ["retailer_id"]
isOneToOne: false
      referencedRelation: "retailers"
      referencedColumns: ["id"]
    }
                  ]
                },"retailers": {
                  Row: {
                    "contact_checked_on": string | null,"contact_email": string | null,"contact_url": string | null,"created_at": string,"id": string,"name": string,"policy_checked_on": string | null,"policy_note": string | null,"policy_source": string | null,"return_policy_url": string | null,"return_window_basis": string,"return_window_days": number | null,"sellers": string,"user_id": string | null,"website": string | null,"withdrawal_email": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_checked_on"?: string | null,"contact_email"?: string | null,"contact_url"?: string | null,"created_at"?: string,"id"?: string,"name": string,"policy_checked_on"?: string | null,"policy_note"?: string | null,"policy_source"?: string | null,"return_policy_url"?: string | null,"return_window_basis"?: string,"return_window_days"?: number | null,"sellers"?: string,"user_id"?: string | null,"website"?: string | null,"withdrawal_email"?: string | null
                  }
                  Update: {
                    "contact_checked_on"?: string | null,"contact_email"?: string | null,"contact_url"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"policy_checked_on"?: string | null,"policy_note"?: string | null,"policy_source"?: string | null,"return_policy_url"?: string | null,"return_window_basis"?: string,"return_window_days"?: number | null,"sellers"?: string,"user_id"?: string | null,"website"?: string | null,"withdrawal_email"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"return_events": {
                  Row: {
                    "created_at": string,"from_status": string | null,"happened_on": string | null,"id": number,"return_id": string,"to_status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_status"?: string | null,"happened_on"?: string | null,"id"?: never,"return_id": string,"to_status": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"from_status"?: string | null,"happened_on"?: string | null,"id"?: never,"return_id"?: string,"to_status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "return_events_return_id_user_id_fkey"
      columns: ["return_id","user_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"return_items": {
                  Row: {
                    "order_id": string,"order_item_id": string,"quantity": number,"return_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "order_id": string,"order_item_id": string,"quantity": number,"return_id": string,"user_id"?: string
                  }
                  Update: {
                    "order_id"?: string,"order_item_id"?: string,"quantity"?: number,"return_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "return_items_order_item_id_order_id_fkey"
      columns: ["order_item_id","order_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id","order_id"]
    },{
      foreignKeyName: "return_items_return_id_order_id_fkey"
      columns: ["return_id","order_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["id","order_id"]
    },{
      foreignKeyName: "return_items_return_id_user_id_fkey"
      columns: ["return_id","user_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"returns": {
                  Row: {
                    "asked_on": string | null,"carrier": string | null,"created_at": string,"declared_on": string | null,"id": string,"notes": string | null,"order_id": string,"reason": string | null,"received_on": string | null,"shipped_on": string | null,"status": string,"tracking_number": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asked_on"?: string | null,"carrier"?: string | null,"created_at"?: string,"declared_on"?: string | null,"id"?: string,"notes"?: string | null,"order_id": string,"reason"?: string | null,"received_on"?: string | null,"shipped_on"?: string | null,"status"?: string,"tracking_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "asked_on"?: string | null,"carrier"?: string | null,"created_at"?: string,"declared_on"?: string | null,"id"?: string,"notes"?: string | null,"order_id"?: string,"reason"?: string | null,"received_on"?: string | null,"shipped_on"?: string | null,"status"?: string,"tracking_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "returns_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"sent_reminders": {
                  Row: {
                    "notice_key": string,"pending": boolean,"sent_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notice_key": string,"pending"?: boolean,"sent_at"?: string,"user_id": string
                  }
                  Update: {
                    "notice_key"?: string,"pending"?: boolean,"sent_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shipment_events": {
                  Row: {
                    "description": string | null,"id": string,"location": string | null,"occurred_at": string,"shipment_id": string,"source": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"id"?: string,"location"?: string | null,"occurred_at": string,"shipment_id": string,"source": string,"status": string,"user_id"?: string
                  }
                  Update: {
                    "description"?: string | null,"id"?: string,"location"?: string | null,"occurred_at"?: string,"shipment_id"?: string,"source"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_events_shipment_id_user_id_fkey"
      columns: ["shipment_id","user_id"]
isOneToOne: false
      referencedRelation: "shipments"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"shipments": {
                  Row: {
                    "carrier": string,"created_at": string,"estimated_delivery_on": string | null,"id": string,"last_synced_at": string | null,"order_id": string,"status": string,"status_source": string,"tracking_number": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier"?: string,"created_at"?: string,"estimated_delivery_on"?: string | null,"id"?: string,"last_synced_at"?: string | null,"order_id": string,"status"?: string,"status_source"?: string,"tracking_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "carrier"?: string,"created_at"?: string,"estimated_delivery_on"?: string | null,"id"?: string,"last_synced_at"?: string | null,"order_id"?: string,"status"?: string,"status_source"?: string,"tracking_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipments_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"shop_messages": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"order_id": string,"recipient": string,"return_id": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"order_id": string,"recipient": string,"return_id"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"order_id"?: string,"recipient"?: string,"return_id"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_messages_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "shop_messages_return_id_user_id_fkey"
      columns: ["return_id","user_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"spending_categories": {
                  Row: {
                    "id": string,"name": string,"slug": string,"sort_order": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"slug": string,"sort_order"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"name"?: string,"slug"?: string,"sort_order"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_preferences": {
                  Row: {
                    "ai_consent_at": string | null,"email_reminders": boolean,"reminder_days": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_consent_at"?: string | null,"email_reminders"?: boolean,"reminder_days"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "ai_consent_at"?: string | null,"email_reminders"?: boolean,"reminder_days"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"waitlist": {
                  Row: {
                    "confirmed_at": string | null,"created_at": string,"email": string,"id": string,"locale": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"locale"?: string | null
                  }
                  Update: {
                    "confirmed_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"locale"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"warranties": {
                  Row: {
                    "created_at": string,"ends_on": string,"id": string,"kind": string,"notes": string | null,"order_id": string,"order_item_id": string | null,"provider": string | null,"starts_on": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"id"?: string,"kind": string,"notes"?: string | null,"order_id": string,"order_item_id"?: string | null,"provider"?: string | null,"starts_on": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"id"?: string,"kind"?: string,"notes"?: string | null,"order_id"?: string,"order_item_id"?: string | null,"provider"?: string | null,"starts_on"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warranties_order_id_user_id_fkey"
      columns: ["order_id","user_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "warranties_order_item_id_order_id_fkey"
      columns: ["order_item_id","order_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id","order_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_credit":
{ Args: { "p_amount_minor": number,"p_note"?: string,"p_on": string,"p_order_id": string,"p_request_id"?: string }; Returns: string
                           },
"advance_return":
{ Args: { "p_carrier"?: string,"p_id": string,"p_on": string,"p_received_minor"?: number,"p_status": string,"p_tracking_number"?: string }; Returns: undefined
                           },
"consume_rate_limit":
{ Args: { "p_bucket": string }; Returns: boolean
                           },
"create_return":
{ Args: { "p_expected_minor": number,"p_items": Json,"p_notes"?: string,"p_order_id": string,"p_reason"?: string }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"finish_shop_message":
{ Args: { "p_id": string,"p_sent": boolean }; Returns: undefined
                           },
"join_waitlist":
{ Args: { "p_email": string,"p_locale"?: string }; Returns: undefined
                           },
"my_file_paths":
{ Args: { "p_limit"?: number }; Returns: string[]
                           },
"receive_mail":
{ Args: { "p_code": string,"p_details": Json,"p_file"?: string,"p_fingerprint": string,"p_kind": string,"p_sender": string }; Returns: string
                           },
"record_refund":
{ Args: { "p_on": string,"p_received_minor": number,"p_rest_open": boolean,"p_return_id": string }; Returns: undefined
                           },
"report_error":
{ Args: { "p_frames": (string)[],"p_name": string,"p_place": string,"p_release": string,"p_side": string }; Returns: undefined
                           },
"return_transition_allowed":
{ Args: { "from_status": string,"to_status": string }; Returns: boolean
                           },
"save_order":
{ Args: { "p_id"?: string,"p_items": Json,"p_order": Json }; Returns: string
                           },
"save_retailer":
{ Args: { "p_basis": string,"p_days": number,"p_id": string,"p_website": string }; Returns: string
                           },
"search_documents":
{ Args: { "p_kind"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: {
              "id": string,"total_count": number
            }[]
                           },
"search_orders":
{ Args: { "p_category"?: string,"p_from"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_retailer"?: string,"p_sort"?: string,"p_status"?: string,"p_to"?: string }; Returns: {
              "id": string,"total_count": number
            }[]
                           },
"set_mail_address":
{ Args: { "p_on": boolean }; Returns: string
                           },
"set_month_budgets":
{ Args: { "p_currency": string,"p_months": Json }; Returns: undefined
                           },
"start_shop_message":
{ Args: { "p_kind": string,"p_order_id": string,"p_recipient": string,"p_return_id": string }; Returns: string
                           },
"take_ai_call":
{ Args: { "p_per_person": number,"p_total": number }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
