# frozen_string_literal: true

require "kramdown"
require "kramdown/converter/html"

module ResearchNotes
  # Kramdown records the first Markdown list marker, but its HTML converter
  # renders every ordered list without a start attribute. CMS editors preserve
  # that number, so a list resumed after an ordinary paragraph otherwise looks
  # correct in the editor and restarts at 1 on the blog.
  #
  # Use the parsed list itself, including nested lists. Do not rewrite Markdown,
  # infer numbering across unrelated lists, or change the original syntax tree.
  module OrderedListStarts
    def convert_ol(element, indent)
      marker = element.options[:first_list_marker].to_s
      return super if element.attr.key?("start") || !marker.match?(/\A\d+\.\z/)

      start = marker.to_i
      return super if start == 1

      rendered = Kramdown::Element.new(
        element.type, element.value, element.attr.merge("start" => start.to_s), element.options
      )
      rendered.children = element.children
      super(rendered, indent)
    end
  end
end

Kramdown::Converter::Html.prepend(ResearchNotes::OrderedListStarts)
