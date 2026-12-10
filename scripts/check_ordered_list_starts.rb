#!/usr/bin/env ruby
# frozen_string_literal: true

# Run with: bundle exec ruby scripts/check_ordered_list_starts.rb
# Exercises the same Kramdown GFM parser and HTML converter used by Jekyll.
require "minitest/autorun"
require "nokogiri"
require "kramdown"
require "kramdown-parser-gfm"
require_relative "../_plugins/ordered_list_starts"

class OrderedListStartsTest < Minitest::Test
  def document(markdown)
    Kramdown::Document.new(markdown, input: "GFM", syntax_highlighter: nil)
  end

  def html(markdown)
    Nokogiri::HTML.fragment(document(markdown).to_html)
  end

  def starts(tree, selector = "ol")
    tree.css(selector).map { |list| Integer(list["start"] || "1") }
  end

  def test_resumed_lists_keep_the_authored_numbers
    source = "1. First\n\nFirst explanation.\n\n2. Second\n\nSecond explanation.\n\n3. Third\n"
    tree = html(source)
    assert_equal [1, 2, 3], starts(tree)
    assert_equal ["First explanation.", "Second explanation."], tree.css("p").map(&:text)
  end

  def test_unrelated_lists_are_not_automatically_renumbered
    tree = html("1. First\n2. Second\n\nSeparate section.\n\n1. New list\n")
    assert_equal [1, 1], starts(tree)
    assert_equal [2, 1], tree.css("ol").map { |list| list.css("> li").length }
  end

  def test_nested_and_multi_paragraph_list_structure_is_preserved
    tree = html(<<~MARKDOWN)
      4. Outer item

         Still inside the same outer item.

         7. Inner item
         8. Next inner item

      5. Next outer item
    MARKDOWN
    assert_equal [4, 7], starts(tree)
    assert_equal 2, tree.at_css("ol").css("> li").length
    assert_equal 2, tree.at_css("ol > li > ol").css("> li").length
    assert_equal "Still inside the same outer item.", tree.at_css("ol > li > p:nth-of-type(2)").text
  end

  def test_zero_and_nonsequential_first_numbers
    assert_equal [0, 12], starts(html("0. Zero\n\nParagraph.\n\n12. Twelve\n"))
  end

  def test_code_unordered_lists_and_explicit_html_starts_are_untouched
    tree = html(<<~'MARKDOWN')
      ```text
      9. A code example
      ```

      A sentence containing 8. is not a list.

      - Bullet
      - Another bullet

      <ol start="6"><li>Existing HTML list</li></ol>
    MARKDOWN
    assert_equal [6], starts(tree)
    assert_equal "9. A code example\n", tree.at_css("pre code").text
    assert_equal 2, tree.css("ul > li").length
    assert_includes tree.css("p").map(&:text), "A sentence containing 8. is not a list."
  end

  def test_task_lists_keep_checkbox_markup_and_list_attributes
    tree = html("3. [x] Done\n4. [ ] Pending\n")
    assert_equal [3], starts(tree)
    assert_includes tree.at_css("ol")["class"], "task-list"
    assert_equal 2, tree.css('input[type="checkbox"]').length
    assert tree.at_css("input").key?("checked")
  end

  def test_explicit_start_attribute_wins_without_mutating_the_tree
    doc = document("3. Third\n")
    list = doc.root.children.find { |node| node.type == :ol }
    before = doc.root.inspect
    assert_includes doc.to_html, '<ol start="3">'
    assert_equal before, doc.root.inspect
    assert_equal doc.to_html, doc.to_html

    list.attr["start"] = "9"
    assert_includes doc.to_html, '<ol start="9">'
  end

  def test_saved_openvla_article_keeps_each_comparison_number
    path = Dir[File.expand_path("../_posts/**/**openvla*.md", __dir__)].first
    skip "OpenVLA article is not present in this checkout" unless path

    source = File.binread(path).force_encoding("UTF-8")
    body = source.sub(/\A---\s*\n.*?\n---\s*\n/m, "")
    tree = html(body)
    expected = {
      "데이터 효율성" => 1,
      "파라미터 및 계산 자원 효율적인 FT" => 2,
      "메모리 효율적인 추론" => 3
    }
    # This article is an active draft. Changing its wording or structure must
    # not block publication; the stable fixtures above cover the converter.
    unless expected.all? { |title, number| body.match?(/^#{number}\. #{Regexp.escape(title)}\s*$/) }
      skip "The draft no longer contains the original numbered comparison excerpt"
    end
    expected.each do |title, number|
      item = tree.css("ol > li").find { |li| li.text.strip == title }
      refute_nil item, "Missing article list item: #{title}"
      assert_equal number, Integer(item.parent["start"] || "1"), title
    end
    assert_equal source, File.binread(path).force_encoding("UTF-8")
  end
end
